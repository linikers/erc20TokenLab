"use client";

import { useState, useEffect } from "react";
import { PRODUTOS } from "@/lib/catalogo";

type ProvedorPix = "mercadopago";

type PixState = {
  /** id da compra (PIX manual) ou do pedido no provedor (ORD.../ORDE_...) */
  id: string;
  pix_amount: number;
  /** copia-e-cola do PIX */
  pix_copy: string;
  pix_key?: string;
  /** PNG do QR (URL do PagBank ou data URI do Mercado Pago) */
  qr_png?: string;
  /** Página hospedada do provedor (alternativa ao QR) */
  link_pagamento?: string;
  /** Onde consultar se já pagou (definido pelo servidor) */
  status_url?: string;
  /** Para onde ir quando liberar */
  acesso_url?: string;
  /** Preenchido = cobrança automática (libera sozinha); ausente = PIX manual */
  provedor?: ProvedorPix;
};

const NOME_PROVEDOR: Record<ProvedorPix, string> = {
  mercadopago: "Mercado Pago",
};

export default function Home() {
  const [checkoutEmail, setCheckoutEmail] = useState("");
  const [checkoutName, setCheckoutName] = useState("");
  const [checkoutCpf, setCheckoutCpf] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"pix_auto" | "bipa" | "pix" | "demo">("pix_auto");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pixData, setPixData] = useState<PixState | null>(null);
  const [btcData, setBtcData] = useState<{ btc_address: string; lightning_invoice: string; bip21_uri: string; btc_amount_brl: number; id: string; instructions: string } | null>(null);
  const [pago, setPago] = useState(false);
  const [referrer, setReferrer] = useState("");
  const [callPreview, setCallPreview] = useState<"balanceOf" | "transfer" | "approve">("balanceOf");

  const CHAMADAS_PREVIEW: Record<"balanceOf" | "transfer" | "approve", string> = {
    balanceOf:
      'await contract.balanceOf("0x71C...89A")\n→ 12.500,00 TLAB (confirmado no bloco #7812044)',
    transfer:
      'await contract.transfer("0x9F2...11B", parseUnits("250", 18))\n→ tx 0x84a1...e902 · evento Transfer emitido',
    approve:
      'await contract.approve(spender, parseUnits("1000", 18))\n→ Allowance atualizado · evento Approval',
  };

  const cpfDigitos = checkoutCpf.replace(/\D/g, "");
  // Os provedores exigem o CPF do comprador (PagBank: customer.tax_id) para criar a cobrança.
  const cpfInvalido = paymentMethod === "pix_auto" && cpfDigitos.length !== 11;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (ref) {
      setReferrer(ref);
      localStorage.setItem("ecr20_ref", ref);
    } else {
      const saved = localStorage.getItem("ecr20_ref");
      if (saved) setReferrer(saved);
    }
  }, []);

  const handleBuy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutEmail || cpfInvalido) return;

    setCheckoutLoading(true);
    setCheckoutError(null);
    setAviso(null);

    try {
      // ---- Pix automático (Mercado Pago → PagBank, na ordem do servidor) ----
      if (paymentMethod === "pix_auto") {
        const resposta = await fetch("/api/pix/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: checkoutEmail,
            name: checkoutName,
            taxId: cpfDigitos,
            ref: referrer,
          }),
        });
        const dados = await resposta.json();

        if (resposta.ok && dados.method === "pix_automatico") {
          setPixData({
            id: dados.order_id,
            pix_amount: dados.amount,
            pix_copy: dados.qr_code,
            qr_png: dados.qr_png,
            link_pagamento: dados.link_pagamento,
            status_url: dados.status_url,
            acesso_url: dados.acesso_url,
            provedor: dados.provedor,
          });
          setBtcData(null);
          setPago(false);
          return;
        }

        if (!resposta.ok) {
          // Nenhum provedor automático conseguiu criar a cobrança agora: gera o
          // PIX manual em vez de deixar o comprador sem meio de pagamento.
          setAviso(
            "Pix automático indisponível agora — geramos o Pix manual; nesse caso a liberação é feita pelo admin.",
          );
          const alternativa = await fetch("/api/create-checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: checkoutEmail,
              name: checkoutName,
              method: "pix",
              ref: referrer,
            }),
          });
          const dadosPix = await alternativa.json();
          if (dadosPix.method === "pix") {
            setPixData({
              id: dadosPix.id,
              pix_amount: dadosPix.pix_amount,
              pix_copy: dadosPix.pix_copy,
              pix_key: dadosPix.pix_key,
            });
            setBtcData(null);
            setPago(false);
            return;
          }
          setCheckoutError(dadosPix.error || "Não foi possível gerar o Pix.");
          return;
        }

        setCheckoutError(dados.error || "Erro ao criar a cobrança no provedor.");
        return;
      }

      // ---- Pix manual / Bitcoin ----
      const response = await fetch("/api/create-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: checkoutEmail, name: checkoutName, method: paymentMethod, ref: referrer }),
      });

      const data = await response.json();

      if (data.url) {
        window.location.href = data.url;
      } else if (data.method === "pix") {
        setPixData({
          id: data.id,
          pix_amount: data.pix_amount,
          pix_copy: data.pix_copy,
          pix_key: data.pix_key,
        });
        setBtcData(null);
      } else if (data.method === "bipa") {
        setBtcData(data);
        setPixData(null);
      } else {
        setCheckoutError(data.error || "Erro ao criar pagamento.");
      }
    } catch {
      setCheckoutError("Erro de conexão. Tente novamente.");
    } finally {
      setCheckoutLoading(false);
    }
  };

  // Leva o comprador até o QR assim que ele aparece — o bloco nasce abaixo do
  // botão, fora da tela em telas pequenas.
  useEffect(() => {
    if (!pixData) return;
    const painel = document.getElementById("pix-painel");
    if (painel) painel.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [pixData]);

  // Pix automático: consulta o status a cada 5s e libera o curso sozinho quando
  // o pagamento cai. A URL de consulta e o destino vêm do servidor, então o front
  // não precisa saber se quem cobrou foi Mercado Pago ou PagBank.
  useEffect(() => {
    const statusUrl = pixData?.status_url;
    if (!statusUrl) return;

    let ativo = true;

    const checar = async () => {
      try {
        const r = await fetch(statusUrl, { cache: "no-store" });
        const d = await r.json();
        if (ativo && d.liberado) {
          setPago(true);
          localStorage.setItem("course_access", "granted");
          window.location.href = pixData?.acesso_url ?? "/course";
        }
      } catch {
        // rede instável: tenta de novo no próximo ciclo
      }
    };

    const timer = setInterval(checar, 5000);
    checar();
    return () => {
      ativo = false;
      clearInterval(timer);
    };
  }, [pixData]);

  return (
    <div className="space-y-16 pb-20">
      {/* Hero em 2 colunas com prova ao vivo do contrato + 3 cards específicos */}
      <div className="space-y-8 pt-2">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5 text-left">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              LABORATÓRIO PRÁTICO · REDE DE TESTE + CURSOS DIRETO NO CÓDIGO
            </span>

            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]">
              Suba seu contrato{" "}
              <span className="bg-gradient-to-r from-emerald-400 to-blue-400 bg-clip-text text-transparent">
                ERC-20
              </span>
              , conecte a carteira e cobre em{" "}
              <span className="bg-gradient-to-r from-emerald-400 to-blue-400 bg-clip-text text-transparent">
                Pix e Bitcoin
              </span>
              .
            </h1>

            <p className="text-base sm:text-lg text-neutral-400 max-w-xl leading-relaxed">
              Sem teoria solta: um DApp Next.js + Ethers.js ligado a um contrato real em
              Solidity, com as chamadas abertas ao lado para você testar e replicar no seu
              projeto.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#cursos"
                className="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-extrabold rounded-xl text-sm transition-all"
              >
                Começar pelo curso · R$ 19
              </a>
              <a
                href="/token"
                className="px-5 py-3 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-neutral-100 font-semibold rounded-xl text-sm transition-all"
              >
                Abrir DApp ao vivo →
              </a>
            </div>

            <div className="flex flex-wrap gap-6 pt-3 border-t border-white/10 text-xs font-mono text-neutral-400">
              <span>
                <strong className="text-neutral-100">3 cursos</strong> práticos
              </span>
              <span>
                <strong className="text-neutral-100">Pix automático</strong> + Lightning
              </span>
              <span>
                <strong className="text-neutral-100">Código-fonte</strong> incluído
              </span>
            </div>
          </div>

          {/* Painel direito: prova visual interativa do contrato */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-neutral-900/90 border border-white/10 overflow-hidden font-mono shadow-2xl">
              <div className="flex items-center justify-between px-4 py-2.5 bg-white/[0.03] border-b border-white/10 text-xs text-neutral-400">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-neutral-700"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-neutral-700"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-neutral-700"></span>
                </div>
                <span>TokenLab.sol · Sepolia Testnet</span>
                <span className="text-emerald-400">● compilado</span>
              </div>

              <div className="p-4 space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-dashed border-white/10">
                  <span className="text-neutral-500">Contrato</span>
                  <span className="text-emerald-400 font-bold">
                    ERC20 (&quot;TokenLab&quot;, &quot;TLAB&quot;)
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-dashed border-white/10">
                  <span className="text-neutral-500">Supply inicial</span>
                  <span className="text-emerald-400 font-bold">1.000.000 TLAB (18 dec)</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-dashed border-white/10">
                  <span className="text-neutral-500">Stack</span>
                  <span className="text-neutral-200">Next.js · Ethers v6 · Hardhat</span>
                </div>

                <pre className="mt-2 p-3 rounded-xl bg-neutral-950 border border-white/10 text-blue-300 text-[11px] leading-relaxed whitespace-pre-wrap">
                  {CHAMADAS_PREVIEW[callPreview]}
                </pre>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  {(["balanceOf", "transfer", "approve"] as const).map((fn) => (
                    <button
                      key={fn}
                      type="button"
                      onClick={() => setCallPreview(fn)}
                      className={`py-2 px-2 rounded-lg text-[11px] font-mono border transition-all ${
                        callPreview === fn
                          ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-300 font-bold"
                          : "bg-white/[0.03] border-white/10 text-neutral-300 hover:border-emerald-400/40"
                      }`}
                    >
                      {fn}()
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-left">
          <div className="p-5 bg-white/[0.03] border border-white/10 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Leitura on-chain</h3>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/25">
                balanceOf · totalSupply
              </span>
            </div>
            <p className="text-neutral-400 text-xs leading-relaxed">
              Saldo, casas decimais, símbolo e eventos Transfer lidos direto do provedor da
              carteira em tempo real.
            </p>
          </div>

          <div className="p-5 bg-white/[0.03] border border-white/10 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Envio e allowance</h3>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/25">
                transfer · approve
              </span>
            </div>
            <p className="text-neutral-400 text-xs leading-relaxed">
              Fluxo completo de assinatura no MetaMask com tratamento de erro de gas, rede
              incorreta e rejeição do usuário.
            </p>
          </div>

          <div className="p-5 bg-white/[0.03] border border-white/10 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Checkout sem intermediário</h3>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                BR Code · Lightning
              </span>
            </div>
            <p className="text-neutral-400 text-xs leading-relaxed">
              Cobrança em Pix automático (webhook liberando acesso em 5s) e Bitcoin
              on-chain/Lightning no mesmo produto.
            </p>
          </div>
        </div>
      </div>

      {/* Trilha de cursos — os dois cursos novos + combo */}
      <div className="max-w-5xl mx-auto" id="cursos">
        <div className="text-center space-y-3 mb-8">
          <span className="inline-block px-4 py-1 bg-blue-500/10 text-blue-400 text-xs font-bold rounded-full border border-blue-500/20 uppercase tracking-wider">
            Trilha
          </span>
          <h2 className="text-3xl font-bold">Cursos</h2>
          <p className="text-neutral-400 text-sm max-w-2xl mx-auto">
            Além do curso completo (logo abaixo), dois cursos curtos para quem já quer colocar a
            mão no código: a interface Web3 e o checkout em Pix e Bitcoin.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {PRODUTOS.filter((p) => p.id !== "curso-erc20").map((p) => {
            const destaque = p.id === "combo-web3";
            const href = p.id === "curso-erc20" ? "#curso" : `/curso/${p.slug}`;
            return (
              <a
                key={p.id}
                href={href}
                className={`flex flex-col justify-between p-6 rounded-2xl border transition-all hover:-translate-y-0.5 ${
                  destaque
                    ? "bg-gradient-to-br from-emerald-600/20 to-blue-600/20 border-emerald-500/40"
                    : "bg-white/5 border-white/10 hover:border-white/25"
                }`}
              >
                <div className="space-y-2">
                  {destaque && (
                    <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                      Melhor valor
                    </span>
                  )}
                  <h3 className="font-bold leading-snug">{p.nome.replace("Curso: ", "")}</h3>
                  <p className="text-xs text-neutral-400 leading-relaxed">{p.chamada}</p>
                </div>
                <div className="mt-4 flex items-end justify-between">
                  <div>
                    <span className="text-2xl font-extrabold">R$ {p.precoCentavos / 100}</span>
                    <span className="ml-2 text-xs text-neutral-500 line-through">
                      R$ {p.ancoraCentavos / 100}
                    </span>
                  </div>
                  <span className="text-xs text-neutral-400">{p.modulos} módulos</span>
                </div>
              </a>
            );
          })}
        </div>
      </div>

      {/* Course Section */}
      <div className="max-w-4xl mx-auto" id="curso">
        <div className="text-center space-y-4 mb-12">
          <span className="inline-block px-4 py-1 bg-emerald-500/10 text-emerald-400 text-xs font-bold rounded-full border border-emerald-500/20 uppercase tracking-wider">
            Novo
          </span>
          <h2 className="text-4xl font-bold">
            Do Zero ao{" "}
            <span className="bg-gradient-to-r from-emerald-400 to-blue-500 bg-clip-text text-transparent">
              Seu Token ERC20
            </span>
          </h2>
          <p className="text-lg text-neutral-400 max-w-2xl mx-auto">
            Aprenda blockchain, Solidity, Next.js e Web3 do absoluto zero.
            Monte seu portfólio e lance seu próprio token na Ethereum.
          </p>
        </div>

        {/* Course Features Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-10">
          {[
            "8 módulos completos do zero ao deploy",
            "Código-fonte do Token Lab incluído",
            "Solidity + OpenZeppelin na prática",
            "Frontend Web3 com Next.js + Ethers.js",
            "Deploy em testnet Sepolia passo a passo",
            "Acesso vitalício + atualizações",
            "Suporte via comunidade",
            "Certificado de conclusão",
          ].map((feature, i) => (
            <div
              key={i}
              className="flex items-start gap-3 p-4 bg-white/5 border border-white/10 rounded-xl"
            >
              <svg
                className="w-5 h-5 text-emerald-400 mt-0.5 flex-shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
              <span className="text-sm text-neutral-300">{feature}</span>
            </div>
          ))}
        </div>

        {/* Pricing Card */}
        <div className="max-w-md mx-auto">
          <div className="p-8 bg-gradient-to-br from-emerald-600/20 to-blue-600/20 border border-emerald-500/30 rounded-2xl text-center space-y-6">
            <div>
              <p className="text-sm text-neutral-400 uppercase tracking-wider mb-2">
                Preço de lançamento
              </p>
              <div className="flex items-center justify-center gap-3">
                <span className="text-5xl font-extrabold text-white">
                  R$ 19
                </span>
                <span className="text-sm text-neutral-500 line-through">
                  R$ 49
                </span>
              </div>
              <p className="text-xs text-neutral-500 mt-1">
                Pagamento único • Acesso vitalício
              </p>
            </div>

            {referrer && (
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-sm text-center">
                <span className="text-emerald-400">🎓 Indicado por <strong>{referrer}</strong> — R$ 19 preço único!</span>
              </div>
            )}

            <form onSubmit={handleBuy} className="space-y-3">
              <div>
                <input
                  type="text"
                  placeholder="Seu nome (opcional)"
                  value={checkoutName}
                  onChange={(e) => setCheckoutName(e.target.value)}
                  className="w-full p-3 bg-neutral-900 border border-white/10 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                />
              </div>
              <div>
                <input
                  type="email"
                  required
                  placeholder="Seu melhor email"
                  value={checkoutEmail}
                  onChange={(e) => setCheckoutEmail(e.target.value)}
                  className="w-full p-3 bg-neutral-900 border border-white/10 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                />
              </div>

              {paymentMethod === "pix_auto" && (
                <div>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="Seu CPF (exigido pelo provedor)"
                    value={checkoutCpf}
                    maxLength={14}
                    onChange={(e) => setCheckoutCpf(e.target.value)}
                    className="w-full p-3 bg-neutral-900 border border-white/10 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  />
                  {checkoutCpf.length > 0 && cpfInvalido && (
                    <p className="text-[11px] text-neutral-500 mt-1 pl-1">
                      Informe os 11 dígitos do CPF para gerar o Pix.
                    </p>
                  )}
                </div>
              )}

              {/* Payment Method Selector */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => { setPaymentMethod("pix_auto"); setPixData(null); setBtcData(null); setPago(false); setAviso(null); }}
                  className={`p-3 rounded-xl text-sm font-bold transition-all border ${
                    paymentMethod === "pix_auto"
                      ? "bg-emerald-600/20 border-emerald-500 text-emerald-400"
                      : "bg-neutral-900 border-white/10 text-neutral-400 hover:border-neutral-500"
                  }`}
                >
                  💠 Pix
                </button>
                <button
                  type="button"
                  onClick={() => { setPaymentMethod("pix"); setPixData(null); setBtcData(null); setPago(false); setAviso(null); }}
                  className={`p-3 rounded-xl text-sm font-bold transition-all border ${
                    paymentMethod === "pix"
                      ? "bg-green-600/20 border-green-500 text-green-400"
                      : "bg-neutral-900 border-white/10 text-neutral-400 hover:border-neutral-500"
                  }`}
                >
                  📱 Pix manual
                </button>
                <button
                  type="button"
                  onClick={() => { setPaymentMethod("bipa"); setPixData(null); setBtcData(null); setPago(false); setAviso(null); }}
                  className={`p-3 rounded-xl text-sm font-bold transition-all border ${
                    paymentMethod === "bipa"
                      ? "bg-orange-600/20 border-orange-500 text-orange-400"
                      : "bg-neutral-900 border-white/10 text-neutral-400 hover:border-neutral-500"
                  }`}
                >
                  ₿ Bitcoin
                </button>
              </div>

              <button
                type="submit"
                disabled={checkoutLoading || !checkoutEmail || cpfInvalido}
                className="w-full py-4 bg-gradient-to-r from-emerald-600 to-blue-600 hover:from-emerald-500 hover:to-blue-500 disabled:from-neutral-700 disabled:to-neutral-700 disabled:text-neutral-500 disabled:cursor-not-allowed text-white font-bold rounded-xl text-lg transition-all shadow-lg hover:shadow-emerald-500/20 active:scale-[0.98]"
              >
                {checkoutLoading ? "Processando..." : "Comprar Agora"}
              </button>
            </form>

            {pixData && (
              <div
                id="pix-painel"
                className="p-4 bg-green-950/30 border border-green-500/30 rounded-xl text-sm space-y-3"
              >
                <p className="text-green-400 font-bold">
                  {pixData.provedor
                    ? `💠 Pix gerado pelo ${NOME_PROVEDOR[pixData.provedor]}!`
                    : "📱 Pix gerado!"}
                </p>
                <p className="text-neutral-300">Pague R$ {pixData.pix_amount.toFixed(2)} via Pix usando o QR Code ou copie o código abaixo:</p>
                <div className="flex justify-center">
                  <img
                    src={pixData.qr_png || `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(pixData.pix_copy)}`}
                    alt="QR Code Pix"
                    className="bg-white p-2 rounded-lg"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={pixData.pix_copy}
                    className="flex-1 p-2 bg-neutral-900 border border-white/10 rounded-lg text-xs font-mono text-green-300"
                  />
                  <button
                    onClick={() => navigator.clipboard.writeText(pixData.pix_copy)}
                    className="px-3 py-2 bg-green-700 hover:bg-green-600 text-white text-xs font-bold rounded-lg transition-all"
                  >
                    Copiar
                  </button>
                </div>
                {pixData.link_pagamento && (
                  <a
                    href={pixData.link_pagamento}
                    target="_blank"
                    rel="noreferrer"
                    className="block text-center text-xs text-blue-400 underline"
                  >
                    ou abrir a página de pagamento do provedor
                  </a>
                )}
                <p className="text-xs text-neutral-400">
                  {pago
                    ? "✅ Pagamento confirmado! Abrindo o curso..."
                    : pixData.provedor
                    ? `Estamos conferindo o pagamento com o ${NOME_PROVEDOR[pixData.provedor]} — o acesso libera sozinho, não precisa avisar ninguém.`
                    : "Após pagar, o acesso será liberado em breve."}
                </p>
                {pixData.provedor && (
                  <p className="text-[11px] text-neutral-500 font-mono">Pedido: {pixData.id}</p>
                )}
              </div>
            )}

            {btcData && (
              <div className="p-4 bg-orange-950/30 border border-orange-500/30 rounded-xl text-sm space-y-3">
                <p className="text-orange-400 font-bold">₿ Bitcoin / Lightning</p>
                <p className="text-neutral-300">Pague R$ 19,00 equivalente em BTC via Lightning (recomendado) ou Bitcoin on-chain:</p>

                <div className="space-y-2">
                  <p className="text-xs text-neutral-500 font-bold uppercase">Lightning (mais rápido)</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={btcData.lightning_invoice}
                      className="flex-1 p-2 bg-neutral-900 border border-white/10 rounded-lg text-xs font-mono text-orange-300 truncate"
                    />
                    <button
                      onClick={() => navigator.clipboard.writeText(btcData.lightning_invoice)}
                      className="px-3 py-2 bg-orange-700 hover:bg-orange-600 text-white text-xs font-bold rounded-lg transition-all flex-shrink-0"
                    >
                      Copiar
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-neutral-500 font-bold uppercase">Bitcoin On-chain</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={btcData.btc_address}
                      className="flex-1 p-2 bg-neutral-900 border border-white/10 rounded-lg text-xs font-mono text-orange-300 truncate"
                    />
                    <button
                      onClick={() => navigator.clipboard.writeText(btcData.btc_address)}
                      className="px-3 py-2 bg-orange-700 hover:bg-orange-600 text-white text-xs font-bold rounded-lg transition-all flex-shrink-0"
                    >
                      Copiar
                    </button>
                  </div>
                </div>

                <p className="text-xs text-neutral-500">
                  Após pagar, o acesso será liberado em breve.
                </p>
              </div>
            )}

            {aviso && (
              <p className="text-amber-400 text-xs">{aviso}</p>
            )}

            {checkoutError && (
              <p className="text-red-400 text-sm">{checkoutError}</p>
            )}

            <p className="text-xs text-neutral-500">
              {paymentMethod === "pix_auto"
                ? "Pagamento via Pix com liberação automática"
                : paymentMethod === "pix"
                ? "Pix manual (chave aleatoria) • liberação pelo admin"
                : "Pagamento via Bitcoin • Lightning (rápido) ou on-chain"}
            </p>
          </div>
        </div>

        {/* Modules Preview */}
        <div className="mt-12 space-y-4">
          <h3 className="text-xl font-bold text-center">O que você vai aprender</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { num: "01", title: "Blockchain", desc: "Fundamentos, consenso, hash" },
              { num: "02", title: "Ethereum", desc: "EVM, Smart Contracts, Gas" },
              { num: "03", title: "Solidity", desc: "ERC20, OpenZeppelin, deploy" },
              { num: "04", title: "Hardhat", desc: "Testes, scripts, redes" },
              { num: "05", title: "Frontend", desc: "Next.js, Ethers.js, MetaMask" },
              { num: "06", title: "Deploy", desc: "Sepolia, Mainnet, Etherscan" },
              { num: "07", title: "Avançado", desc: "Mint, Burn, Approve" },
              { num: "08", title: "Marketing", desc: "Tokenomics, comunidade" },
            ].map((mod) => (
              <div
                key={mod.num}
                className="p-4 bg-white/5 border border-white/10 rounded-xl text-center hover:bg-white/[0.07] transition-colors"
              >
                <span className="text-xs text-emerald-400 font-bold">
                  MÓDULO {mod.num}
                </span>
                <h4 className="text-sm font-bold text-white mt-1">
                  {mod.title}
                </h4>
                <p className="text-xs text-neutral-500 mt-1">{mod.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CTA Final */}
      <div className="max-w-2xl mx-auto text-center space-y-6 p-12 bg-gradient-to-br from-blue-600/10 to-purple-600/10 border border-blue-500/20 rounded-2xl">
        <h2 className="text-3xl font-bold">
          Pronto para dominar Web3?
        </h2>
        <p className="text-neutral-400">
          R$ 19 é menos que um pizza. Invista no seu futuro como desenvolvedor
          blockchain.
        </p>
        <a
          href="#curso"
          className="inline-block px-10 py-4 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-bold rounded-xl transition-all shadow-lg"
        >
          Quero Meu Acesso
        </a>
      </div>
    </div>
  );
}
