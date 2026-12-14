"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { useWeb3 } from "@/context/Web3Context";

const primaryLinks = [
  { name: "Home", href: "/" },
  { name: "Curso", href: "/course" },
  { name: "Como Usar", href: "/how-to-use" },
  { name: "Sobre", href: "/about" },
];

const dappLinks = [
  { name: "Dashboard", href: "/dashboard", code: "balanceOf()" },
  { name: "Token", href: "/token", code: "totalSupply()" },
  { name: "Transfer", href: "/transfer", code: "transfer()" },
  { name: "Approve", href: "/approve", code: "approve()" },
];

export default function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDappOpen, setIsDappOpen] = useState(false);
  const pathname = usePathname();
  const { account, isConnected, networkName, connect, disconnect } = useWeb3();

  const truncatedAddress = account
    ? `${account.slice(0, 6)}...${account.slice(-4)}`
    : "";

  const isDappActive = dappLinks.some((l) => l.href === pathname);

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-neutral-950/85 backdrop-blur-md border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5 flex-shrink-0 group">
              <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-400 to-blue-600 flex items-center justify-center font-mono text-xs font-extrabold text-neutral-950">
                20
              </span>
              <span className="text-lg font-extrabold tracking-tight text-white group-hover:text-emerald-300 transition-colors whitespace-nowrap">
                ERC20 Token Lab
              </span>
              <span className="hidden lg:inline-block text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                Solidity 0.8 · OpenZeppelin
              </span>
            </Link>

            <div className="hidden md:flex items-center gap-1">
              {primaryLinks.map((link) => (
                <Link
                  key={link.name}
                  href={link.href}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                    pathname === link.href
                      ? "bg-white/10 text-white"
                      : "text-neutral-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  {link.name}
                </Link>
              ))}

              {/* Dropdown Ferramentas DApp */}
              <div
                className="relative"
                onMouseEnter={() => setIsDappOpen(true)}
                onMouseLeave={() => setIsDappOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setIsDappOpen((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                    isDappActive
                      ? "bg-white/10 text-white"
                      : "text-neutral-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <span>Ferramentas DApp</span>
                  <span className="text-xs text-neutral-500">▾</span>
                </button>

                <div
                  className={`absolute left-0 top-full pt-1.5 w-56 z-50 transition-all ${
                    isDappOpen ? "opacity-100 visible" : "opacity-0 invisible pointer-events-none"
                  }`}
                >
                  <div className="rounded-xl bg-neutral-900/95 backdrop-blur-md border border-white/10 p-1.5 shadow-2xl space-y-0.5">
                    {dappLinks.map((link) => (
                      <Link
                        key={link.name}
                        href={link.href}
                        onClick={() => setIsDappOpen(false)}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                          pathname === link.href
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "text-neutral-200 hover:bg-white/5 hover:text-white"
                        }`}
                      >
                        <span>{link.name}</span>
                        <span className="font-mono text-[10px] text-neutral-500">
                          {link.code}
                        </span>
                      </Link>
                    ))}
                    {isConnected && (
                      <Link
                        href="/admin"
                        onClick={() => setIsDappOpen(false)}
                        className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-neutral-400 hover:bg-white/5 hover:text-white border-t border-white/5 mt-1 pt-2"
                      >
                        <span>Admin</span>
                        <span className="font-mono text-[10px] text-neutral-500">owner</span>
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right side: network + wallet status */}
          <div className="hidden md:flex items-center gap-3 flex-shrink-0">
            <div className="flex items-center gap-2 px-3 py-1 bg-white/[0.04] border border-white/10 rounded-full text-xs text-neutral-400 font-mono whitespace-nowrap">
              <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full shadow-[0_0_8px_#34d399]"></span>
              {networkName}
            </div>

            {isConnected ? (
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-2 px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded-lg">
                  <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full"></span>
                  <span className="text-xs text-emerald-200 font-mono">
                    {truncatedAddress}
                  </span>
                </div>
                <button
                  onClick={disconnect}
                  className="text-xs text-neutral-400 hover:text-white transition-colors"
                >
                  Sair
                </button>
              </div>
            ) : (
              <button
                onClick={connect}
                className="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-extrabold rounded-lg transition-all whitespace-nowrap"
              >
                Conectar
              </button>
            )}
          </div>

          {/* Mobile menu button */}
          <div className="-mr-2 flex md:hidden">
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              type="button"
              className="inline-flex items-center justify-center p-2 rounded-md text-neutral-400 hover:text-white hover:bg-white/10 focus:outline-none transition-all"
              aria-controls="mobile-menu"
              aria-expanded={isMenuOpen}
            >
              <span className="sr-only">Open main menu</span>
              {!isMenuOpen ? (
                <svg
                  className="block h-6 w-6"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M4 6h16M4 12h16M4 18h16"
                  />
                </svg>
              ) : (
                <svg
                  className="block h-6 w-6"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      <div
        className={`md:hidden transition-all duration-300 ease-in-out ${
          isMenuOpen ? "max-h-screen opacity-100" : "max-h-0 opacity-0 overflow-hidden"
        }`}
        id="mobile-menu"
      >
        <div className="px-3 pt-2 pb-4 space-y-1 bg-neutral-950/95 border-b border-white/10">
          {[...primaryLinks, ...dappLinks].map((link) => (
            <Link
              key={link.name}
              href={link.href}
              onClick={() => setIsMenuOpen(false)}
              className={`block px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                pathname === link.href
                  ? "bg-white/10 text-white"
                  : "text-neutral-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              {link.name}
            </Link>
          ))}
          {isConnected && (
            <Link
              href="/admin"
              onClick={() => setIsMenuOpen(false)}
              className="block px-3 py-2 rounded-lg text-sm font-medium text-neutral-400 hover:bg-white/5 hover:text-white"
            >
              Admin
            </Link>
          )}
          <div className="border-t border-white/10 pt-3 mt-3 px-2">
            {isConnected ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 bg-emerald-400 rounded-full"></span>
                  <span className="text-xs text-neutral-300 font-mono">
                    {truncatedAddress}
                  </span>
                </div>
                <span className="text-xs text-neutral-500 font-mono">{networkName}</span>
              </div>
            ) : (
              <button
                onClick={() => {
                  connect();
                  setIsMenuOpen(false);
                }}
                className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-sm font-extrabold rounded-lg transition-all"
              >
                Conectar MetaMask
              </button>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
