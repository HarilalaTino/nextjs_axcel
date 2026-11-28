import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import NavMenu from "@/components/layout/header";
import TopMenu from "@/components/ui/home/top-menu";
import { CourierPaymentDetails } from "@/components/ui/shared/courier-cart";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CourierCart");
  return { title: t("paymentTitle") };
}

export default function CourierPaymentPage() {
  return (
    <>
      <TopMenu />
      <NavMenu />
      <CourierPaymentDetails />
    </>
  );
}
