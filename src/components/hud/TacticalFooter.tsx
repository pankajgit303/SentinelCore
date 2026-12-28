import { ArrowUpRight } from 'lucide-react';

export function TacticalFooter() {
  return (
    <footer
      data-testid="tactical-footer"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-center justify-center px-2 pb-2.5 pt-1"
    >
      <div className="pointer-events-auto inline-flex max-w-full items-center whitespace-nowrap rounded-full border border-white/[0.06] bg-[#03060C]/80 px-2.5 sm:px-3 py-0.5 text-[10px] sm:text-[11px] tracking-wide text-slate-400 backdrop-blur-md">
        <span>© 2026 SentinelCore 3D • Designed &amp; Developed by&nbsp;</span>
        <a
          href="https://pankajportfolioo.vercel.app/"
          target="_blank"
          rel="noopener noreferrer"
          className="group inline-flex items-center gap-0.5 font-medium text-slate-200 transition-colors duration-200 hover:text-[#00E5FF]"
        >
          <span>Pankaj Singha</span>
          <ArrowUpRight className="h-3 w-3 text-[#38BDF8] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#00E5FF]" />
        </a>
      </div>
    </footer>
  );
}
