'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import {
    User,
    Building2,
    MapPin,
    Headset,
    HeartHandshake,
    Scale,
} from 'lucide-react';
import { AppPathname, Link } from '@/i18n/navigation';

type AppRoute = Extract<AppPathname, string>;

const HERO_IMAGES = ['/images/home/hero-bg-1.jpg', '/images/home/hero-bg-2.jpg'];

export type ServiceCard = {
    titleKey: string;
    descriptionKey: string;
    ctaKey: string;
    href: AppRoute;
    icon: ReactNode;
};

function ArrowIcon({ className = '' }: { className?: string }) {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={className}
        >
            <line x1="5" y1="12" x2="19" y2="12" />
            <polyline points="12 5 19 12 12 19" />
        </svg>
    );
}

export const SERVICES: ServiceCard[] = [
    {
        titleKey: 'individual.title',
        descriptionKey: 'individual.description',
        ctaKey: 'create',
        href: '/creation-entreprise-individuelle',
        icon: <User size={20} />,
    },
    {
        titleKey: 'sarl.title',
        descriptionKey: 'sarl.description',
        ctaKey: 'create',
        href: '/creation-societe-sarl-sarlu',
        icon: <Building2 size={20} />,
    },
    {
        titleKey: 'association.title',
        descriptionKey: 'association.description',
        ctaKey: 'create',
        href: '/creation-ong-association',
        icon: <HeartHandshake size={20} />,
    },
    {
        titleKey: 'domiciliation.title',
        descriptionKey: 'domiciliation.description',
        ctaKey: 'domiciliate',
        href: '/domiciliation',
        icon: <MapPin size={20} />
    },
    {
        titleKey: 'legalDepartment.title',
        descriptionKey: 'legalDepartment.description',
        ctaKey: 'legale',
        href: '/conseil-juridique',
        icon: <Scale size={20} />
    },
    {
        titleKey: 'recruitment.title',
        descriptionKey: 'recruitment.description',
        ctaKey: 'contact',
        href: '/recrutement',
        icon: <Headset size={20} />
    },
];

type ServiceCardItemProps = {
    service: ServiceCard;
    titleAs?: 'h2' | 'span';
};

export function ServiceCardItem({ service, titleAs = 'h2' }: ServiceCardItemProps) {
    const t = useTranslations('Home');
    const TitleTag = titleAs;

    return (
        <div className="group relative flex h-full min-h-[250px] flex-col overflow-hidden rounded-2xl bg-white p-5 shadow-lg shadow-slate-900/5 ring-1 ring-slate-100 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl hover:shadow-slate-900/10 hover:ring-secondary/20">
            <span className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-secondary transition-transform duration-300 ease-out group-hover:scale-x-100" />

            <span
                className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white text-primary ring-1 ring-slate-100 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:ring-secondary/40"
            >
                {service.icon}
            </span>

            <TitleTag className="min-h-[3.5rem] text-lg font-extrabold uppercase leading-7 text-primary/80">
                {t(`services.${service.titleKey}`)}
            </TitleTag>

            <p className="mt-1 min-h-[3rem] text-sm leading-6 text-slate-500">{t(`services.${service.descriptionKey}`)}</p>

            <Link
                href={service.href}
                className="group/cta relative mt-auto inline-flex w-fit items-center gap-1.5 overflow-hidden rounded-full py-2 pl-4 pr-3 text-sm font-semibold text-secondary"
            >
                <span className="absolute inset-0 bg-gradient-to-r from-secondary/20 via-secondary/10 to-secondary/0 transition-opacity duration-500 ease-out group-hover:opacity-0" />

                <span className="absolute inset-0 bg-gradient-to-r from-secondary/10 via-secondary/20 to-secondary/30 opacity-0 transition-opacity duration-500 ease-out group-hover:opacity-100" />

                <span className="relative z-10">{t('learnMore')}</span>
                <ArrowIcon className="relative z-10 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
        </div>
    );
}

function AnimatedHeroCard({ service, index }: { service: ServiceCard; index: number }) {
    const cardRef = useRef<HTMLDivElement>(null);
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        const card = cardRef.current;

        if (!card) return;

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setIsVisible(true);
                    observer.disconnect();
                }
            },
            { threshold: 0.1 },
        );

        observer.observe(card);

        return () => observer.disconnect();
    }, []);

    return (
        <div
            ref={cardRef}
            className={`h-full transition-all duration-700 ease-out ${isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-8 scale-95 opacity-0'
                }`}
            style={{ transitionDelay: `${index * 100}ms` }}
        >
            <ServiceCardItem service={service} />
        </div>
    );
}

function HeroBottomCurve() {
    return (
        <svg
            className="absolute inset-x-0 bottom-0 hidden z-10 h-16 w-full text-white lg:block lg:h-20"
            viewBox="0 0 1920 160"
            preserveAspectRatio="none"
            aria-hidden="true"
        >
            <path
                d="M0,0 C 480,140 1440,140 1920,0 L1920,160 L0,160 Z"
                fill="currentColor"
            />
        </svg>
    );
}


export default function HeroServices() {
    const [activeImage, setActiveImage] = useState(0);
    const t = useTranslations('Home');

    useEffect(() => {
        if (HERO_IMAGES.length <= 1) return;
        const interval = setInterval(() => {
            setActiveImage((prev) => (prev + 1) % HERO_IMAGES.length);
        }, 5000);
        return () => clearInterval(interval);
    }, []);

    return (
        <section className="relative bg-white">
            <div className=" relative h-[420px] overflow-hidden md:h-[820px] lg:h-[740px]">
                {HERO_IMAGES.map((src, index) => (
                    <Image
                        key={src}
                        src={src}
                        alt={t('heroImageAlt')}
                        fill
                        priority={index === 0}
                        sizes="100vw"
                        className={`object-cover transition-opacity duration-1000 ease-in-out ${index === activeImage ? 'opacity-100' : 'opacity-0'
                            }`}
                    />
                ))}
                <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/70 to-transparent" />

                <div className="pointer-events-none absolute inset-x-0 top-3 z-30 flex justify-center px-4 sm:top-5 sm:px-6">
                    <Link
                        href="/recuperation-traduction-document"
                        className="hero-courier-cta-pulse pointer-events-auto inline-flex w-full max-w-[90vw] items-center justify-center rounded-full bg-secondary px-4 py-2 text-center text-xs font-bold leading-snug text-white transition-transform duration-300 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-secondary sm:w-auto sm:px-6 sm:py-3 sm:text-base"
                    >
                        {t('heroCourierCta')}
                    </Link>
                </div>

                <div className="absolute block inset-x-0 top-0 z-20 px-6 pt-20 sm:pt-24 md:hidden lg:px-8">
                    <div className="mx-auto max-w-7xl">
                        <div className="max-w-2xl">
                            <h1 className="text-2xl xs:text-3xl font-bold leading-tight text-white sm:text-4xl lg:text-[2.75rem]">
                                {t('heroTitle')}
                            </h1>
                            <p className="mt-4 max-w-xl text-base text-white/80 sm:text-lg">
                                {t('heroDescription')}
                            </p>

                            <div className="mt-6 flex flex-wrap items-center gap-4">
                                <Link
                                    href="/contact"
                                    className="inline-flex items-center justify-center rounded-full bg-secondary px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-secondary/30 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-secondary/40"
                                >
                                    {t('heroContact')}
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="hidden md:block absolute inset-0 items-center px-6 md:flex lg:px-8">

                    <div className="mx-auto grid max-w-7xl grid-cols-2 gap-5 lg:grid-cols-3">
                        {SERVICES.map((service, index) => (
                            <AnimatedHeroCard key={service.titleKey} service={service} index={index} />
                        ))}
                    </div>
                </div>

                {/* Courbe en bas du hero */}
                <HeroBottomCurve />
            </div>
        </section>
    );
}