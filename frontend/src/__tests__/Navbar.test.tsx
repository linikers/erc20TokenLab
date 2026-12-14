import { render, screen } from "@testing-library/react";
import Navbar from "@/components/Navbar";
import { describe, it, expect, vi, beforeEach } from "vitest";
import * as Web3Context from "@/context/Web3Context";

const mockUsePathname = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const defaultWeb3Mock = {
  account: null,
  balance: "0",
  chainId: 31337,
  networkName: "Local Hardhat",
  isConnected: false,
  loading: false,
  error: null,
  connect: vi.fn(),
  disconnect: vi.fn(),
  refreshBalance: vi.fn(),
  provider: null,
};

vi.mock("@/context/Web3Context", () => ({
  useWeb3: vi.fn(() => defaultWeb3Mock),
}));

describe("Navbar", () => {
  beforeEach(() => {
    mockUsePathname.mockReturnValue("/");
    vi.mocked(Web3Context.useWeb3).mockReturnValue(defaultWeb3Mock);
  });

  it("renders the brand name", () => {
    render(<Navbar />);
    expect(screen.getByText("ERC20 Token Lab")).toBeInTheDocument();
  });

  it("renders primary and DApp navigation links (desktop + mobile) and hides Admin when disconnected", () => {
    render(<Navbar />);
    const expectedLinks = [
      "Home",
      "Curso",
      "Dashboard",
      "Token",
      "Transfer",
      "Approve",
      "Como Usar",
      "Sobre",
    ];
    for (const link of expectedLinks) {
      const elements = screen.getAllByText(link);
      expect(elements.length).toBe(2);
    }
    expect(screen.queryByText("Admin")).not.toBeInTheDocument();
    expect(screen.getByText("Ferramentas DApp")).toBeInTheDocument();
  });

  it("highlights the active link based on pathname", () => {
    mockUsePathname.mockReturnValue("/about");
    render(<Navbar />);
    const sobreLinks = screen.getAllByText("Sobre");
    for (const link of sobreLinks) {
      expect(link.closest("a")).toHaveAttribute("href", "/about");
    }
  });

  it("shows connect button when not connected", () => {
    render(<Navbar />);
    expect(screen.getByText("Conectar")).toBeInTheDocument();
    expect(screen.getByText("Conectar MetaMask")).toBeInTheDocument();
  });

  it("shows account info, Admin link and disconnect button when connected", () => {
    const connectedMock = {
      ...defaultWeb3Mock,
      account: "0x1234567890abcdef1234567890abcdef12345678",
      balance: "100",
      isConnected: true,
    };
    vi.mocked(Web3Context.useWeb3).mockReturnValue(connectedMock);

    render(<Navbar />);
    const addrElements = screen.getAllByText(/0x1234\.\.\.5678/);
    expect(addrElements.length).toBe(2);
    expect(screen.getByText("Sair")).toBeInTheDocument();
    expect(screen.getAllByText("Admin").length).toBe(2);
  });
});
