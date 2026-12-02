import { FaGithub, FaLinkedinIn, FaTelegram, FaXTwitter } from "react-icons/fa6";

const socials = [
  { href: "https://x.com/Alien_Proto", label: "X", Icon: FaXTwitter },
  { href: "https://t.me/alien_protocol_xyz", label: "Telegram", Icon: FaTelegram },
  { href: "https://www.linkedin.com/company/alien-protocol", label: "LinkedIn", Icon: FaLinkedinIn },
  { href: "https://github.com/Alien-Protocol", label: "GitHub", Icon: FaGithub },
];

export function Footer() {
  return (
    <footer className="relative z-10 border-t border-white/10 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-8 px-4 py-10 sm:px-9 sm:py-12 md:flex-row md:items-center md:justify-between lg:px-12">
        <div className="max-w-md">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/Alien-Protocol_2.png" alt="" width={36} height={36} className="size-8 mix-blend-screen sm:size-9" />
            <span className="font-orbitron text-lg font-bold tracking-wide sm:text-xl">Alien Protocol</span>
          </div>
          <p className="mt-5 text-base leading-relaxed text-white/70">Real-world collateral. USDC lending. Built on Stellar.</p>
          <a href="mailto:hello@alien-protocol.xyz" className="mt-5 inline-block text-sm text-white/50 transition-colors hover:text-white">hello@alien-protocol.xyz</a>
        </div>
        <FooterMeta />
      </div>
    </footer>
  );
}

function FooterMeta() {
  return (
        <div className="flex flex-col-reverse items-start gap-5 md:items-end">
          <p className="text-sm text-white/40">{new Date().getFullYear()} Alien Protocol — All Rights Reserved</p>
          <nav aria-label="Social links" className="flex items-center gap-3">
            {socials.map(({ href, label, Icon }) => (
              <a key={href} href={href} target="_blank" rel="noreferrer" aria-label={label} title={label}
                className="inline-flex size-11 items-center justify-center rounded-full bg-white/10 text-white/85 transition-colors hover:bg-white/20 hover:text-white">
                <Icon className="size-4" aria-hidden />
              </a>
            ))}
          </nav>
        </div>
  );
}
