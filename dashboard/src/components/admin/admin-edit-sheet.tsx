import { tr } from '@/context/language/locale';
import type { ComponentProps, ReactNode } from "react";
import { FileText, SquarePen, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import "./admin-edit-sheet.css";

type AdminEditSheetProps = {
  title: string;
  description: string;
  saving: boolean;
  finalFocus?: ComponentProps<typeof SheetContent>["finalFocus"];
  wide?: boolean;
  viewOnly?: boolean;
  children: ReactNode;
};

export function AdminEditSheet({ title, description, saving, finalFocus, wide, viewOnly, children }: AdminEditSheetProps) {
  const Icon = viewOnly ? FileText : SquarePen;
  return (
    <SheetContent className={wide ? "admin-edit-sheet admin-edit-sheet-wide" : "admin-edit-sheet"} overlayClassName="admin-edit-sheet-overlay"
      showCloseButton={false} finalFocus={finalFocus}>
      <SheetHeader className="flex-row items-center justify-between gap-3 px-5 py-3">
        <SheetTitle className="flex items-center gap-2 font-semibold">
          <Icon size={18} aria-hidden="true" />{title}
        </SheetTitle>
        <SheetDescription className="sr-only">{description}</SheetDescription>
        <SheetClose render={<Button variant="outline" size="icon-sm" aria-label={viewOnly ? tr("关闭详情") : tr("关闭编辑")} disabled={saving} />}>
          <X aria-hidden="true" />
        </SheetClose>
      </SheetHeader>
      {children}
    </SheetContent>
  );
}
