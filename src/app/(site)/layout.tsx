import { SvgDefs } from "@/components/site/parts";
import "@/styles/site.css";
import "@/styles/package.css";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SvgDefs />
      <a className="skip" href="#main">Skip to content</a>
      {children}
    </>
  );
}
