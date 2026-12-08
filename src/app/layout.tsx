import type { Metadata, Viewport } from "next";
import {connection} from "next/server";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "./globals.css";
import "./cycle.css";
import "./erp.css";
import "./company-map.css";
import { Toaster } from "@/components/ui/sonner";

export const metadata: Metadata = {
  title: "سيزار | طبقة القرار لتوزيع المواد الغذائية",
  description:
    "طبقة القرار لشركة توزيع المواد الغذائية المبردة والمجمدة والجافة والمعلبة والحلويات: انحراف، توصية، مهمة، قرار — لأربعة مستخدمين فقط من المستفيدين.",
};

export const viewport: Viewport = {
  themeColor: "#f5f5f4",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection();
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body className="antialiased bg-background text-foreground">
        {children}
        <Toaster theme="light" position="bottom-center" containerAriaLabel="الإشعارات" dir="rtl" richColors />
      </body>
    </html>
  );
}
