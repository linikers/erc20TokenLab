import { NextResponse } from "next/server";
import { writeFileSync, existsSync, readFileSync } from "fs";
import path from "path";
import { getProduto } from "@/lib/catalogo";
import { gerarPixEstatico } from "@/lib/pix";

const PURCHASES_PATH = path.join(process.cwd(), "src/data/purchases.json");

// Pix key / BTC address lidos de variável de ambiente (nunca explícitos no código)
const PIX_KEY = process.env.PIX_STATIC_KEY || "";
const PIX_MERCHANT = process.env.PIX_MERCHANT || "CURSO ERC20";
const PIX_CITY = process.env.PIX_CITY || "SAO PAULO";
const BTC_STATIC_ADDRESS = process.env.BTC_STATIC_ADDRESS || "";
const LN_STATIC_INVOICE = process.env.LN_STATIC_INVOICE || "";

function savePurchase(data: {
  id: string;
  email: string;
  name: string;
  amount: number;
  method: string;
  ref?: string;
  produto?: string;
}) {
  const purchases = existsSync(PURCHASES_PATH)
    ? JSON.parse(readFileSync(PURCHASES_PATH, "utf-8"))
    : [];
  purchases.push({
    id: data.id,
    email: data.email,
    name: data.name || "",
    product: data.produto || "curso-erc20",
    amount: data.amount,
    currency: "BRL",
    status: "approved",
    payment_method: data.method,
    referred_by: data.ref || "",
    created_at: new Date().toISOString(),
  });
  writeFileSync(PURCHASES_PATH, JSON.stringify(purchases, null, 2));
}

/**
 * Checkout dos meios locais: Pix manual (chave estatica), Bitcoin/Lightning e demo.
 *
 * A cobranca no PagBank nao mora mais aqui: ela e feita em /api/pagbank/checkout
 * (API de Pedidos, com QR real e liberacao automatica). Este arquivo segue como
 * fallback quando o PagBank nao esta configurado.
 */
export async function POST(request: Request) {
  try {
    const { email, name, method = "pix", ref, produto } = await request.json();

    if (!email) {
      return NextResponse.json({ error: "Email é obrigatório" }, { status: 400 });
    }

    // Preço e nome vêm do catálogo — o cliente escolhe o produto, nunca o valor.
    const item = getProduto(produto);
    const PRECO = item.precoCentavos / 100;
    const PRODUTO = item.nome;

    const baseUrl = process.env.NEXT_PUBLIC_URL || "http://localhost:3000";


    // ---- BIPA ----
    if (method === "bipa") {
      const apiKey = process.env.BIPA_API_KEY;
      if (apiKey && apiKey !== "SUA_CHAVE_BIPA") {
        const invoice = {
          amount: PRECO,
          currency: "BRL",
          description: PRODUTO,
          callback_url: `${baseUrl}/api/webhook?method=bipa`,
          external_id: email,
        };

        const response = await fetch("https://api.bipa.app/v1/invoices", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-API-Key": apiKey,
          },
          body: JSON.stringify(invoice),
        });

        const data = await response.json();

        if (data.id || data.lightning_invoice) {
          return NextResponse.json({
            lightning_invoice: data.lightning_invoice,
            id: data.id,
            method: "bipa",
          });
        }

        return NextResponse.json(
          { error: "Erro na Bipa: " + JSON.stringify(data) },
          { status: 500 },
        );
      }

      // Bipa sem chave cai no demo
    }

    // ---- BITCOIN / LIGHTNING (estático) ----
    if (method === "bipa") {
      if (!BTC_STATIC_ADDRESS) {
        return NextResponse.json(
          { error: "Pagamento Bitcoin indisponível no momento." },
          { status: 503 },
        );
      }
      const purchaseId = `btc_${Date.now()}`;
      const btcAddress = BTC_STATIC_ADDRESS;
      const lightningInvoice = LN_STATIC_INVOICE;
      const bip21Uri = lightningInvoice
        ? `bitcoin:${btcAddress}?amount=0&lightning=${lightningInvoice}`
        : `bitcoin:${btcAddress}`;

      // Tenta salvar localmente
      try {
        const purchases = existsSync(PURCHASES_PATH)
          ? JSON.parse(readFileSync(PURCHASES_PATH, "utf-8"))
          : [];
        purchases.push({
          id: purchaseId,
          email,
          name: name || "",
          product: item.id,
          amount: PRECO,
          currency: "BRL",
          status: "pending",
          payment_method: "btc",
          btc_address: btcAddress,
          referred_by: ref || "",
          created_at: new Date().toISOString(),
        });
        writeFileSync(PURCHASES_PATH, JSON.stringify(purchases, null, 2));
      } catch (e) {
        console.warn("[BTC] Nao foi possivel salvar:", e);
      }

      return NextResponse.json({
        id: purchaseId,
        method: "bipa",
        btc_address: btcAddress,
        lightning_invoice: lightningInvoice,
        bip21_uri: bip21Uri,
        btc_amount_brl: PRECO,
        status: "pending",
        instructions: "Pague via Lightning (rápido) ou on-chain. Acesso sera liberado em breve.",
      });
    }

    // ---- PIX ----
    if (method === "pix") {
      if (!PIX_KEY) {
        return NextResponse.json(
          { error: "Chave Pix manual não configurada no servidor." },
          { status: 503 },
        );
      }
      const purchaseId = `pix_${Date.now()}`;
      const pixPayload = gerarPixEstatico({
        chave: PIX_KEY,
        nome: PIX_MERCHANT,
        cidade: PIX_CITY,
        valorReais: PRECO,
        txid: purchaseId,
      });

      // Tenta salvar localmente, mas nao trava se falhar (Vercel = read-only fs)
      try {
        const purchases = existsSync(PURCHASES_PATH)
          ? JSON.parse(readFileSync(PURCHASES_PATH, "utf-8"))
          : [];
        purchases.push({
          id: purchaseId,
          email,
          name: name || "",
          product: item.id,
          amount: PRECO,
          currency: "BRL",
          status: "pending",
          payment_method: "pix",
          pix_key: PIX_KEY,
          referred_by: ref || "",
          created_at: new Date().toISOString(),
        });
        writeFileSync(PURCHASES_PATH, JSON.stringify(purchases, null, 2));
      } catch (e) {
        console.warn("[Pix] Nao foi possivel salvar purchase localmente (Vercel?):", e);
      }

      return NextResponse.json({
        id: purchaseId,
        method: "pix",
        pix_key: PIX_KEY,
        pix_payload: pixPayload,
        pix_amount: PRECO,
        pix_copy: pixPayload,
        status: "pending",
        instructions: "Pague o PIX acima e em breve o acesso sera liberado.",
      });
    }

    // ---- DEMO MODE (somente fora de produção e quando explicitamente pedido) ----
    if (method !== "demo" || process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Método de pagamento inválido." },
        { status: 400 },
      );
    }

    const purchaseId = `demo_${Date.now()}`;
    savePurchase({
      id: purchaseId,
      email,
      name: name || "",
      amount: PRECO,
      method: "demo",
      ref,
      produto: item.id,
    });

    return NextResponse.json({
      url: `${item.paginaAcesso}?purchase_id=${purchaseId}`,
      id: purchaseId,
      method: "demo",
      demo: true,
    });
  } catch (error) {
    console.error("Checkout error:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
