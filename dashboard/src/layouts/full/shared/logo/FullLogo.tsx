import { tr } from '@/context/language/locale';
import { Link } from "react-router";

const FullLogo = () => {
  return (
    <Link to="/" className="flex items-center gap-2" aria-label={tr("FrameDock 首页")}>
      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-white ring-1 ring-black/10">
        <img className="size-6" src="/framedock-mark.png" alt="" width={24} height={24} />
      </span>
      <span className="hidden whitespace-nowrap text-base font-semibold lg:inline group-data-[state=collapsed]:hidden">FrameDock</span>
    </Link>

  );
};

export default FullLogo;
