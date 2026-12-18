import { ScrollToTop } from "@/components/ScrollToTop";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ScrollToTop />
      <main className="flex-1">{children}</main>
    </>
  );
}
