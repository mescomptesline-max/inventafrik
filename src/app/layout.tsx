import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/montserrat";
import "./globals.css";
import { ClientLabels } from "@/components/ClientLabels";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: { default: `InventAfrik — ${t("app.tagline")}`, template: "%s · InventAfrik" },
    description: t("app.description"),
    applicationName: "InventAfrik",
    robots: process.env.APP_ENV === "production" ? undefined : { index: false, follow: false },
  };
}

export const viewport: Viewport = { themeColor: "#0A2D6B", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { t, locale } = await getT();
  const labels = {
    confirm: t("common.confirm"), cancel: t("common.cancel"), confirmTitle: t("common.confirmTitle"), loading: t("common.loading"),
    invalid: t("errors.invalid_field"), saved: t("common.saved"), done: t("common.done"), serverError: t("errors.server"),
    close: t("common.close"), send: t("common.send"), locale, read: t("msg.read"), sent: t("msg.sent"), attachment: t("msg.attachment"),
    write: t("msg.write"), attach: t("msg.attach"), noMessages: t("msg.noMessages"), sessionExpired: t("errors.session_expired"),
  };
  return (
    <html lang={locale}>
      <body>
        <ClientLabels labels={labels}>{children}</ClientLabels>
      </body>
    </html>
  );
}
