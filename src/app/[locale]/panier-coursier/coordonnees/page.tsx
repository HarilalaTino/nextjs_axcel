import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import NavMenu from "@/components/layout/header";
import TopMenu from "@/components/ui/home/top-menu";
import { CourierCartDetails } from "@/components/ui/shared/courier-cart";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CourierCart");
  return { title: t("registrationTitle") };
}

export default function CourierRegistrationPage() {
  return (
    <>
      <TopMenu />
      <NavMenu />
      <CourierCartDetails view="registration" />
    </>
  );
}
