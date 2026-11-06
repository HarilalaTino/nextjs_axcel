import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CourierCartDetails } from '@/components/ui/shared/courier-cart';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('CourierCart');
  return { title: t('title') };
}

export default function CourierCartPage() {
  return <CourierCartDetails />;
}
