'use client';

import { useCallback, useRef, useState } from 'react';
import ReCAPTCHA from 'react-google-recaptcha';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import {
  AlertCircle,
  ArrowRight,
  BanknoteArrowUp,
  Check,
  CheckCircle2,
  Info,
  Mail,
  MessageSquareText,
  Phone,
  UserRound,
} from 'lucide-react';
import frenchMessages from '../../../../messages/fr.json';
import TopMenu from '@/components/ui/home/top-menu';
import NavMenu from '@/components/layout/header';
import { formaterNombre } from '@/utils/hooks';
import { useCourierCart } from '@/components/ui/shared/courier-cart';
import { TopCenterNotification } from '@/components/ui/shared/top-center-notification';

type Origin = 'malgache' | 'etranger' | 'non-specifie';
type SelectableOrigin = Exclude<Origin, 'non-specifie'>;
type DomiciliationDuration = '6' | '12';

const ORIGIN_UNSPECIFIED: Origin = 'non-specifie';

type FormState = {
  nom: string;
  phone: string;
  whatsapp: string;
  email: string;
  requestSlugs: string[];
  quantities: Record<string, number>;
  message: string;
  domiciliationDuration: DomiciliationDuration | null;
};

type TextField = 'nom' | 'phone' | 'whatsapp' | 'email' | 'message';

type RequestOption = {
  slug: string;
  labelKey: string;
  quantityAware?: boolean;
  quantityOptions?: readonly number[];
  unitPriceSuffixKey?: string;
  unitPriceAr?: number;
  pricesByOrigin?: Partial<Record<SelectableOrigin, number>>;
  pricesByQuantity?: Record<number, number>;
};

type RequestCategory = {
  key: string;
  labelKey: string;
  options: RequestOption[];
  standalone?: boolean;
};

type SpecialCategory = RequestCategory & { selectedKey: string };

/* --------------------------------------------------------------------------- */
/* Request catalog (categories -> subcategories) */
/* Each slug is unique: the selection is always done by slug. */
/* --------------------------------------------------------------------------- */
const REQUEST_CATALOG: RequestCategory[] = [
  {
    key: 'creation',
    labelKey: 'requestCategories.creation',
    options: [
      { slug: 'sole-proprietorship-creation', labelKey: 'requestOptions.soleProprietorshipCreation', pricesByOrigin: { malgache: 240000, etranger: 400000 } },
      { slug: 'sarl-creation', labelKey: 'requestOptions.sarlCreation', pricesByOrigin: { malgache: 400000, etranger: 500000 } },
      { slug: 'sarlu-creation', labelKey: 'requestOptions.sarluCreation', pricesByOrigin: { malgache: 400000, etranger: 500000 } },
      { slug: 'for-profit-association', labelKey: 'requestOptions.forProfitAssociation', unitPriceAr: 400000 },
      { slug: 'non-profit-association', labelKey: 'requestOptions.nonProfitAssociation', unitPriceAr: 400000 },
      { slug: 'establishment-of-religious-association', labelKey: 'requestOptions.establishmentOfReligiousAssociation', unitPriceAr: 2000000 },
      { slug: 'society-creation-sa', labelKey: 'requestOptions.societyCreationSa' },
      { slug: 'society-creation-sau', labelKey: 'requestOptions.societyCreationSau' },
      { slug: 'society-creation-sci', labelKey: 'requestOptions.societyCreationSci' },
      { slug: 'travel-agency-creation', labelKey: 'requestOptions.travelAgencyCreation', unitPriceAr: 2000000 },
      { slug: 'hotel-and-restaurant-creation', labelKey: 'requestOptions.hotelAndRestaurantCreation' },
      { slug: 'request-for-vanilla-and-clove-approval', labelKey: 'requestOptions.requestForVanillaAndCloveApproval' },
      { slug: 'mine-declaration-certificate', labelKey: 'requestOptions.mineDeclarationCertificate' },
      { slug: 'wholesale-design', labelKey: 'requestOptions.wholesaleDesign', unitPriceAr: 1300000 },
      {
        slug: 'domiciliation',
        labelKey: 'requestOptions.domiciliation',
        quantityAware: true,
        quantityOptions: [6, 12],
        unitPriceAr: 100000,
        unitPriceSuffixKey: 'form.perMonth',
      },
    ],
  },
  {
    key: 'courier',
    labelKey: 'requestCategories.courier',
    options: [
      { slug: 'baccalaureate-degree', labelKey: 'requestOptions.baccDegree', quantityAware: true, unitPriceAr: 200000 },
      { slug: 'baccalaureate-transcript', labelKey: 'requestOptions.baccTranscript', quantityAware: true, unitPriceAr: 100000 },
      { slug: 'certificate-of-achievement', labelKey: 'requestOptions.achievementCertificate', quantityAware: true, unitPriceAr: 100000 },
      { slug: 'licence-degree', labelKey: 'requestOptions.licence', quantityAware: true, unitPriceAr: 200000 },
      { slug: 'masters-degree', labelKey: 'requestOptions.diplomeMaster', quantityAware: true, unitPriceAr: 200000 },
      { slug: 'birth-certificate-copy', labelKey: 'requestOptions.birthCertificateCopy', quantityAware: true, unitPriceAr: 30000 },
      { slug: 'birth-certificate-translation', labelKey: 'requestOptions.birthCertificateTranslation', quantityAware: true, unitPriceAr: 50000 },
      { slug: 'marriage-certificate', labelKey: 'requestOptions.marriageCertificate', quantityAware: true, unitPriceAr: 30000 },
      { slug: 'marriage-certificate-translation', labelKey: 'requestOptions.marriageCertificateTranslation', quantityAware: true, unitPriceAr: 50000 },
      { slug: 'criminal-record-certificate', labelKey: 'requestOptions.bulletin3', quantityAware: true, pricesByQuantity: { 1: 38000, 2: 46000, 3: 54000 } },
      { slug: 'national-id-certification', labelKey: 'requestOptions.cinCertification', quantityAware: true, unitPriceAr: 30000 },
      { slug: 'nationality-certificate-retrieval', labelKey: 'requestOptions.nationalityCertificateRetrieval', quantityAware: true, unitPriceAr: 50000 },
      { slug: 'recent-commercial-register-extract', labelKey: 'requestOptions.rcsRetrieval', quantityAware: true },
      { slug: 'fop-equivalence-retrieval', labelKey: 'requestOptions.fopEquivalence', unitPriceAr: 100000, quantityAware: true },
      { slug: 'certificate-of-market-authorization', labelKey: 'requestOptions.certificateOfMarketAuthorization', quantityAware: true, unitPriceAr: 300000 },
      { slug: 'bank-account-creation', labelKey: 'requestOptions.bankAccountCreation', unitPriceAr: 100000 },
      { slug: 'sim-card-creation', labelKey: 'requestOptions.simCardCreation', unitPriceAr: 100000, quantityAware: true },
      { slug: 'vehicle-registration-card-change', labelKey: 'requestOptions.vehicleRegistrationCardChange', unitPriceAr: 100000 },
      { slug: 'vehicle-mutation', labelKey: 'requestOptions.vehicleMutation', unitPriceAr: 100000 },
      { slug: 'administrative-procedures-for-automobiles', labelKey: 'requestOptions.courierAutomobileProcedure', quantityAware: true },
    ],
  },
  {
    key: 'legalDepartment',
    labelKey: 'requestCategories.legalDepartment',
    options: [
      { slug: 'employment-contract', labelKey: 'requestOptions.employmentContract' },
      { slug: 'lease-contract', labelKey: 'requestOptions.leaseContract' },
      { slug: 'service-provider-contract', labelKey: 'requestOptions.serviceProviderContract' },
      { slug: 'legal-consulting', labelKey: 'requestOptions.legalConsulting' },
      { slug: 'dismissal-assistance', labelKey: 'requestOptions.dismissalAssistance' },
      { slug: 'internal-regulations', labelKey: 'requestOptions.internalRegulations' },
      { slug: 'cnaps-ostie-affiliation', labelKey: 'requestOptions.cnapsOstieAffiliation' },
      { slug: 'irsa-declaration', labelKey: 'requestOptions.irsaDeclaration' },
    ],
  },
  {
    key: 'roomRental',
    labelKey: 'requestCategories.roomRental',
    options: [
      { slug: 'office-room-rental', labelKey: 'requestOptions.officeRoomRental' },
      { slug: 'meeting-room-rental', labelKey: 'requestOptions.meetingRoomRental' },
      { slug: 'training-room-rental', labelKey: 'requestOptions.trainingRoomRental' },
      { slug: 'hr-training', labelKey: 'requestOptions.hrTraining' },
    ],
  },
  {
    key: 'adviceAndAssistance',
    labelKey: 'requestCategories.adviceAndAssistance',
    options: [
      { slug: 'company-creation-consulting', labelKey: 'requestOptions.companyCreationConsulting' },
      { slug: 'company-modification-assistance', labelKey: 'requestOptions.companyModificationAssistance' },
      { slug: 'business-formalization-assistance', labelKey: 'requestOptions.businessFormalizationAssistance' },
      { slug: 'strategic-consulting-for-entrepreneurs', labelKey: 'requestOptions.strategicConsultingForEntrepreneurs' },
    ],
  },
  {
    key: 'recruitment',
    labelKey: 'requestCategories.recruitment',
    options: [
      { slug: 'senior-accountant', labelKey: 'requestOptions.seniorAccountant' },
      { slug: 'telesales-agents', labelKey: 'requestOptions.telesalesAgents' },
      { slug: 'field-agents', labelKey: 'requestOptions.fieldAgents' },
      { slug: 'graphic-design-intern', labelKey: 'requestOptions.graphicDesignIntern' },
      { slug: 'cleaner', labelKey: 'requestOptions.cleaner' },
      { slug: 'sales-representative', labelKey: 'requestOptions.salesRepresentative' },
      { slug: 'field-sales-representative', labelKey: 'requestOptions.fieldSalesRepresentative' },
      { slug: 'bank-branch-manager', labelKey: 'requestOptions.bankBranchManager' },
      { slug: 'administrative-assistant', labelKey: 'requestOptions.administrativeAssistant' },
      { slug: 'prospector', labelKey: 'requestOptions.prospector' },
      { slug: 'partnerships-manager', labelKey: 'requestOptions.partnershipsManager' },
    ],
  },
  {
    key: 'otherDemand',
    labelKey: 'otherDemand',
    standalone: true,
    options: [{ slug: 'other-demand', labelKey: 'otherDemand' }],
  },
];
const SPECIAL_CATEGORIES: SpecialCategory[] = [
  { key: 'taxCard', selectedKey: 'taxcard', labelKey: 'requestOptions.taxCardRenewal', standalone: true, options: [{ slug: 'tax-card-renewal', labelKey: 'requestOptions.taxCardRenewal' }] },
  { key: 'activity', selectedKey: 'activity', labelKey: 'requestOptions.activityChange', standalone: true, options: [{ slug: 'activity-change', labelKey: 'requestOptions.activityChange' }] },
  { key: 'headOffice', selectedKey: 'headoffice', labelKey: 'requestOptions.headOfficechanded', standalone: true, options: [{ slug: 'head-office-change', labelKey: 'requestOptions.headOfficechanded' }] },
  { key: 'closure', selectedKey: 'closure', labelKey: 'requestOptions.businessClosure', standalone: true, options: [{ slug: 'business-closure', labelKey: 'requestOptions.businessClosure' }] },
  { key: 'letter', selectedKey: 'letter', labelKey: 'requestOptions.administrativeLetter', standalone: true, options: [{ slug: 'administrative-letter', labelKey: 'requestOptions.administrativeLetter' }] },
  { key: 'requests', selectedKey: 'requests', labelKey: 'requestOptions.variousRequests', standalone: true, options: [{ slug: 'various-requests', labelKey: 'requestOptions.variousRequests' }] },
];

/* -------------------------------------------------------------------------- */
/*  Origine : ?rate=citizen | stranger                                         */
/* -------------------------------------------------------------------------- */
const RATE_TO_ORIGIN: Record<string, SelectableOrigin> = {
  citizen: 'malgache',
  stranger: 'etranger',
};

const getOriginFromRate = (rate: string | null): SelectableOrigin | null =>
  rate ? RATE_TO_ORIGIN[rate.toLowerCase()] ?? null : null;

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */
const ALL_OPTIONS: Array<RequestOption & { categoryKey: string }> = [...REQUEST_CATALOG, ...SPECIAL_CATEGORIES].flatMap(
  (category) => category.options.map((option) => ({ ...option, categoryKey: category.key })),
);

const REGISTERED_OFFICE_SLUGS = [
  'sarl-creation',
  'sarlu-creation',
  'society-creation-sa',
  'society-creation-sau',
  'society-creation-sci',
  'sole-proprietorship-creation',
] as const;

const DOMICILIATION_PRICES: Record<DomiciliationDuration, number> = {
  '6': 600000,
  '12': 1200000,
};

const isRegisteredOfficeAvailable = (slug: string): boolean =>
  REGISTERED_OFFICE_SLUGS.includes(slug as (typeof REGISTERED_OFFICE_SLUGS)[number]);

const getSpecialCategory = (selected: string | null): SpecialCategory | null =>
  selected ? SPECIAL_CATEGORIES.find((category) => category.selectedKey === selected.toLowerCase()) ?? null : null;

/** 
* Determines the pre-selection from the query params. 
* - ?selected=<key> -> special category (only one option) 
* - ?type=slug1,slug2,... -> several pre-checked options (unknown slugs ignored) 
* - otherwise -> no option checked 
* The URL is only read on arrival: it is not updated with each click. 
*/
function resolveQuery(type: string | null, selected: string | null): { slugs: string[]; categoryKey: string | null } {
  const special = getSpecialCategory(selected);
  if (special) {
    return { slugs: [special.options[0].slug], categoryKey: special.key };
  }

  const requested = (type?.toLowerCase().split(',') ?? []).map((value) => value.trim()).filter(Boolean);
  const matches = ALL_OPTIONS.filter(
    (option) => requested.includes(option.slug) && REQUEST_CATALOG.some((category) => category.key === option.categoryKey),
  );
  const slugs = Array.from(new Set(matches.map((option) => option.slug)));

  if (slugs.length > 0) {
    return { slugs, categoryKey: matches[0].categoryKey };
  }

  return { slugs: [], categoryKey: REQUEST_CATALOG[0].key };
}

const getInitialForm = (requestSlugs: string[]): FormState => ({
  nom: '',
  phone: '',
  whatsapp: '',
  email: '',
  requestSlugs,
  quantities: Object.fromEntries(
    requestSlugs.map((slug) => {
      const option = ALL_OPTIONS.find((item) => item.slug === slug);
      return [slug, option?.quantityOptions?.[0] ?? 1];
    }),
  ),
  message: '',
  domiciliationDuration: null,
});

const getFrenchOptionLabel = (labelKey: string): string => {
  const quotePage = frenchMessages.QuotePage as unknown as Record<string, unknown>;
  const prefix = 'requestOptions.';

  if (labelKey.startsWith(prefix)) {
    const options = quotePage.requestOptions as Record<string, string>;
    return options[labelKey.slice(prefix.length)] ?? labelKey;
  }

  const value = quotePage[labelKey];
  return typeof value === 'string' ? value : labelKey;
};

const getOptionUnitPrice = (option: RequestOption, quantity: number, origin: Origin): number | null => {
  if (option.pricesByQuantity) {
    const totalPrice = option.pricesByQuantity[quantity];
    return totalPrice === undefined ? null : totalPrice / quantity;
  }

  if (option.pricesByOrigin) {
    const displayedOrigin: SelectableOrigin = origin === 'etranger' ? 'etranger' : 'malgache';
    const originPrice = option.pricesByOrigin[displayedOrigin];
    return originPrice ?? null;
  }

  return option.unitPriceAr ?? null;
};

const getOptionTotalPrice = (option: RequestOption, quantity: number, origin: Origin): number | null => {
  if (option.pricesByQuantity) {
    return option.pricesByQuantity[quantity] ?? null;
  }

  const unitPrice = getOptionUnitPrice(option, quantity, origin);
  return unitPrice === null ? null : unitPrice * quantity;
};

const getOptionPrice = (option: RequestOption, quantity: number, origin: Origin): string | null => {
  const totalPrice = getOptionTotalPrice(option, quantity, origin);
  return totalPrice === null ? null : `${formaterNombre(totalPrice)} Ar`;
};

type FieldErrors = Partial<Record<'nom' | 'phone' | 'requestType', string>>;

/* -------------------------------------------------------------------------- */
/*  Shared input classes (mobile < 425px first, then min-[425px]: and up)      */
/* -------------------------------------------------------------------------- */
const INPUT_BASE =
  'w-full min-w-0 rounded-xl border bg-white px-3 py-2.5 text-sm outline-none transition focus:ring-2 min-[425px]:px-4 min-[425px]:py-3';
const INPUT_OK = 'border-slate-200 focus:border-secondary focus:ring-secondary/20';
const INPUT_ERROR = 'border-red-300 focus:border-red-500 focus:ring-red-100';

export default function QuotePage() {
  const t = useTranslations('QuotePage');
  const courierTranslation = useTranslations('CourierCart');
  const globalTranslation = useTranslations('Global');
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { addItem, isHydrated } = useCourierCart();
  const requestedType = searchParams.get('type');
  const requestedRate = searchParams.get('rate');
  const requestedSelected = searchParams.get('selected');

  // Translation keys are dynamic
  const label = (key: string) => t(key as never);

  const initialQuery = resolveQuery(requestedType, requestedSelected);

  const specialActive = getSpecialCategory(requestedSelected) !== null;
  const visibleCategories: RequestCategory[] = specialActive
    ? SPECIAL_CATEGORIES.filter((category) => category.key === initialQuery.categoryKey)
    : REQUEST_CATALOG;

  const showOrigin = !specialActive;

  const [openCategory, setOpenCategory] = useState<string | null>(initialQuery.categoryKey);
  const originOptions: Array<{ value: SelectableOrigin; label: string; description: string }> = [
    {
      value: 'malgache',
      label: t('origin.malgache'),
      description: t('origin.malgacheDescription'),
    },
    {
      value: 'etranger',
      label: t('origin.etranger'),
      description: t('origin.etrangerDescription'),
    },
  ];
  const [origin, setOrigin] = useState<Origin>(
    () => getOriginFromRate(requestedRate) ?? ORIGIN_UNSPECIFIED,
  );
  const [form, setForm] = useState<FormState>(() => getInitialForm(initialQuery.slugs));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notification, setNotification] = useState<{
    status: 'success' | 'error';
    title: string;
    message: string;
  } | null>(null);
  const [captchaError, setCaptchaError] = useState<string | null>(null);
  const recaptchaRef = useRef<ReCAPTCHA>(null);
  const closeNotification = useCallback(() => setNotification(null), []);

  const queryKey = `${requestedType}|${requestedRate}|${requestedSelected}`;
  const [prevQueryKey, setPrevQueryKey] = useState(queryKey);

  if (prevQueryKey !== queryKey) {
    setPrevQueryKey(queryKey);

    const query = resolveQuery(requestedType, requestedSelected);
    setForm((prev) => ({
      ...prev,
      requestSlugs: query.slugs,
      domiciliationDuration: query.slugs.some(isRegisteredOfficeAvailable)
        ? prev.domiciliationDuration
        : null,
    }));
    setOpenCategory(query.categoryKey);
    setOrigin(getOriginFromRate(requestedRate) ?? ORIGIN_UNSPECIFIED);
  }

  const validateText = (field: 'nom' | 'phone', value: string): string | null => {
    const trimmed = value.trim();

    if (field === 'nom') {
      if (!trimmed) return t('errors.fullNameRequired');
      if (trimmed.length < 2) return t('errors.fullNameMinLength');
      return null;
    }

    if (!trimmed) return t('errors.phoneRequired');
    if (!/^(?:\+?[0-9\s().-]{8,20})$/.test(trimmed)) return t('errors.phoneInvalid');
    return null;
  };

  const validateRequests = (requestSlugs: string[]): string | null => {
    const hasValid = requestSlugs.some((slug) => ALL_OPTIONS.some((option) => option.slug === slug));
    return hasValid ? null : t('errors.requestTypeRequired');
  };

  const validateForm = (): boolean => {
    const nextErrors: FieldErrors = {
      nom: validateText('nom', form.nom) ?? undefined,
      phone: validateText('phone', form.phone) ?? undefined,
      requestType: validateRequests(form.requestSlugs) ?? undefined,
    };

    setFieldErrors(nextErrors);
    return !Object.values(nextErrors).some((message) => Boolean(message));
  };

  const handleInputChange = (field: TextField, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (field === 'nom' || field === 'phone') {
      setFieldErrors((prev) => ({ ...prev, [field]: validateText(field, value) ?? undefined }));
    }
    setSubmitted(false);
    setError(null);
    setNotification(null);
  };

  const handleDomiciliationDurationChange = (
    domiciliationDuration: DomiciliationDuration,
  ) => {
    setForm((prev) => ({ ...prev, domiciliationDuration }));
    setSubmitted(false);
    setError(null);
    setNotification(null);
  };

  const handleToggleOption = (option: RequestOption) => {
    const exists = form.requestSlugs.includes(option.slug);
    const requestSlugs = exists
      ? form.requestSlugs.filter((slug) => slug !== option.slug)
      : [...form.requestSlugs, option.slug];

    setForm((prev) => ({
      ...prev,
      requestSlugs,
      quantities: {
        ...prev.quantities,
        [option.slug]: exists
          ? prev.quantities[option.slug] ?? option.quantityOptions?.[0] ?? 1
          : option.quantityOptions?.[0] ?? 1,
      },
      domiciliationDuration: requestSlugs.some(isRegisteredOfficeAvailable)
        ? prev.domiciliationDuration
        : null,
    }));
    setFieldErrors((prev) => ({ ...prev, requestType: validateRequests(requestSlugs) ?? undefined }));
    setSubmitted(false);
    setError(null);
    setNotification(null);
  };

  const handleQuantityChange = (
    slug: string,
    value: number,
    quantityOptions?: readonly number[],
  ) => {
    if (quantityOptions && !quantityOptions.includes(value)) return;
    const quantity = Math.max(1, Number.isFinite(value) ? Math.round(value) : 1);
    setForm((prev) => ({
      ...prev,
      quantities: { ...prev.quantities, [slug]: quantity },
    }));
  };

  const handlePayCourierDirectly = () => {
    if (!isHydrated) return;
    const courierCategory = REQUEST_CATALOG.find(
      (category) => category.key === 'courier',
    );
    if (!courierCategory) return;

    courierCategory.options
      .filter((option) => form.requestSlugs.includes(option.slug))
      .forEach((option) => {
        addItem({
          slug: option.slug,
          label: label(option.labelKey),
          quantity: form.quantities[option.slug] ?? 1,
          quantityAware: Boolean(option.quantityAware),
          unitPriceAr: option.unitPriceAr,
          pricesByQuantity: option.pricesByQuantity,
        });
      });

    router.push('/panier-coursier');
  };

  const handleCategoryClick = (category: RequestCategory) => {
    if (category.standalone) {
      setOpenCategory(category.key);
      handleToggleOption(category.options[0]);
      return;
    }
    setOpenCategory((prev) => (prev === category.key ? null : category.key));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotification(null);

    if (showOrigin && origin === ORIGIN_UNSPECIFIED) {
      const message = t('errors.originRequired');
      setError(message);
      setNotification({
        status: 'error',
        title: t('errors.title'),
        message,
      });
      return;
    }

    if (!validateForm()) {
      const message = t('errors.formInvalid');
      setError(message);
      setNotification({
        status: 'error',
        title: t('errors.title'),
        message,
      });
      return;
    }

    const captchaToken = recaptchaRef.current?.getValue();
    if (!captchaToken) {
      const message = t('errors.captchaRequired');
      setCaptchaError(message);
      setNotification({
        status: 'error',
        title: t('errors.title'),
        message,
      });
      return;
    }
    setCaptchaError(null);

    const {
      requestSlugs: selectedSlugs,
      quantities: selectedQuantities,
      domiciliationDuration,
      ...formFields
    } = form;
    const selectedRequests = ALL_OPTIONS
      .filter((option) => selectedSlugs.includes(option.slug))
      .map((option) => {
        const quantity = selectedQuantities[option.slug] ?? 1;
        const label = getFrenchOptionLabel(option.labelKey);
        const price = getOptionPrice(option, quantity, origin);
        return { slug: option.slug, label, quantity, price };
      });
    const selectedRequestLabels = selectedRequests.map(({ label, quantity, price }) =>
      `${label} (x${quantity})${price ? ` : ${price}` : ''}`,
    );
    if (domiciliationDuration) {
      selectedRequestLabels.push(
        `${t(
          domiciliationDuration === '6'
            ? 'form.domiciliationSixMonths'
            : 'form.domiciliationTwelveMonths',
        )} : ${formaterNombre(DOMICILIATION_PRICES[domiciliationDuration])} Ar`,
      );
    }

    const payload = {
      ...formFields,
      domicilierAxcel: domiciliationDuration !== null,
      domiciliationDuration,
      demande: selectedRequestLabels,
      origin,
      captchaToken,
    };

    setIsSubmitting(true);
    setError(null);
    
    try {
      const response = await fetch('/api/devis', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || t('errors.generic'));
      }

      setSubmitted(true);
      setNotification({
        status: 'success',
        title: t('success.title'),
        message: t('success.description'),
      });
      setForm(getInitialForm([]));
      setOpenCategory(REQUEST_CATALOG[0].key);
      setOrigin(ORIGIN_UNSPECIFIED);
      recaptchaRef.current?.reset();
      router.replace(pathname, { scroll: false });
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : t('errors.unknown');
      setError(message);
      setNotification({
        status: 'error',
        title: t('errors.title'),
        message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentCategory = visibleCategories.find((category) => category.key === openCategory);
  const selectedOptions = ALL_OPTIONS.filter((option) => form.requestSlugs.includes(option.slug));
  const hasQuantityAwareOptions = selectedOptions.some(
    (option) => option.quantityAware,
  );
  const titleKey = showOrigin ? 'title' : 'noCardsTitle';
  const showRegisteredOffice = form.requestSlugs.some(isRegisteredOfficeAvailable);

  return (
    <>
      <TopMenu />
      <NavMenu />
      {notification && (
        <TopCenterNotification
          {...notification}
          onClose={closeNotification}
        />
      )}

      {/* pb-24 on mobile: keeps the floating scroll-to-top button from hiding the submit button */}
      <main className="overflow-x-hidden bg-slate-50 px-2 pb-24 pt-6 min-[425px]:px-4 sm:px-6 sm:py-12 lg:px-8">
        <div className="mx-auto max-w-5xl">
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_20px_60px_rgba(21,32,57,0.08)] min-[425px]:rounded-[2rem] min-[425px]:p-6 sm:p-8 lg:p-12">
            <div className="mx-auto max-w-2xl text-center">
              <h1 className="text-xs font-semibold uppercase tracking-[0.18em] text-secondary min-[425px]:text-sm">
                {t('eyebrow')}
              </h1>
              <h2 className="mt-3 text-2xl font-black text-primary min-[425px]:text-3xl sm:text-4xl">
                {t(titleKey)}
              </h2>
              <p className="mt-3 text-sm text-slate-600 sm:text-base">
                {t('subtitle')}
              </p>
            </div>

            {showOrigin && (
              <div
                role="radiogroup"
                className="mt-6 grid grid-cols-1 gap-3 min-[425px]:mt-10 min-[425px]:gap-4 md:grid-cols-2"
              >
                {originOptions.map((option) => {
                  const selected = origin === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setOrigin(option.value);
                        setSubmitted(false);
                      }}
                      className={`min-w-0 rounded-2xl border p-4 text-left transition-all duration-200 min-[425px]:p-5 ${selected
                        ? 'border-secondary bg-secondary/5 shadow-md shadow-secondary/10'
                        : 'border-slate-200 bg-white hover:border-secondary/60 hover:bg-slate-50'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-3 min-[425px]:gap-4">
                        <span className="min-w-0 text-base font-bold text-primary min-[425px]:text-lg">{option.label}</span>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${selected ? 'border-secondary bg-secondary' : 'border-slate-300 bg-white'
                            }`}
                        >
                          {selected && <span className="h-2 w-2 rounded-full bg-white" />}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-slate-600 min-[425px]:mt-3">{option.description}</p>
                    </button>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              noValidate
              className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-3 min-[425px]:mt-10 min-[425px]:rounded-3xl min-[425px]:p-5 sm:p-6"
            >
              <div className="grid grid-cols-1 gap-4 min-[425px]:gap-5 md:grid-cols-2">
                <label className="block min-w-0">
                  <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-primary">
                    <UserRound className="h-4 w-4 shrink-0 text-secondary" />
                    {t('form.fullName')}<span className="text-red-500">*</span>
                  </span>
                  <input
                    type="text"
                    value={form.nom}
                    onChange={(event) => handleInputChange('nom', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.nom)}
                    className={`${INPUT_BASE} ${fieldErrors.nom ? INPUT_ERROR : INPUT_OK}`}
                  />
                  {fieldErrors.nom && <p className="mt-1 text-xs text-red-600">{fieldErrors.nom}</p>}
                </label>

                <label className="block min-w-0">
                  <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-primary">
                    <Phone className="h-4 w-4 shrink-0 text-secondary" />
                    {t('form.phone')}<span className="text-red-500">*</span>
                  </span>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(event) => handleInputChange('phone', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.phone)}
                    className={`${INPUT_BASE} ${fieldErrors.phone ? INPUT_ERROR : INPUT_OK}`}
                  />
                  {fieldErrors.phone && <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>}
                </label>

                <label className="block min-w-0">
                  <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-primary">
                    <Phone className="h-4 w-4 shrink-0 text-secondary" />
                    WhatsApp
                  </span>
                  <input
                    type="tel"
                    value={form.whatsapp}
                    onChange={(event) => handleInputChange('whatsapp', event.target.value)}
                    className={`${INPUT_BASE} ${INPUT_OK}`}
                  />
                </label>

                <label className="block min-w-0">
                  <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-primary">
                    <Mail className="h-4 w-4 shrink-0 text-secondary" />
                    {t('form.email')}
                  </span>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(event) => handleInputChange('email', event.target.value)}
                    placeholder={t('form.emailPlaceholder')}
                    className={`${INPUT_BASE} ${INPUT_OK}`}
                  />
                </label>

                <fieldset className="block min-w-0 md:col-span-2">
                  <legend className="mb-3 block text-sm font-semibold text-primary">
                    {t('form.requestType')} <span className="text-red-500">*</span>
                  </legend>

                  {/* Catégories : ouvrent un panneau, ou basculent directement l'option si standalone */}
                  <div className="flex flex-wrap gap-2 min-[425px]:gap-2.5">
                    {visibleCategories.map((category) => {
                      const selectedCount = category.options.filter((option) =>
                        form.requestSlugs.includes(option.slug),
                      ).length;
                      const isOpen = openCategory === category.key;
                      const isActive = category.standalone ? selectedCount > 0 : isOpen;

                      return (
                        <button
                          key={category.key}
                          type="button"
                          {...(category.standalone
                            ? { 'aria-pressed': isActive }
                            : { 'aria-expanded': isOpen })}
                          onClick={() => handleCategoryClick(category)}
                          className={`inline-flex max-w-full items-center gap-2 break-words rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 min-[425px]:px-4 min-[425px]:py-2 min-[425px]:text-sm ${isActive
                            ? 'border-secondary bg-secondary text-white shadow-sm'
                            : 'border-slate-200 bg-white text-primary hover:border-secondary/60 hover:text-secondary'
                            }`}
                        >
                          {category.standalone && selectedCount > 0 && <Check className="h-3.5 w-3.5 shrink-0" />}
                          {label(category.labelKey)}
                          {!category.standalone && selectedCount > 0 && (
                            <span
                              className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${isActive ? 'bg-white text-secondary' : 'bg-secondary text-white'
                                }`}
                            >
                              {selectedCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {currentCategory?.key === 'recruitment' && (
                    <p className="mt-8 text-sm text-muted-foreground">
                      {globalTranslation('recruitmentInfo')}
                    </p>
                  )}

                  {currentCategory && !currentCategory.standalone && (
                    <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {currentCategory.options.map((option) => {
                        const isOptionSelected = form.requestSlugs.includes(option.slug);
                        const quantity = form.quantities[option.slug] ?? 1;
                        const displayedOrigin: SelectableOrigin = origin === 'etranger' ? 'etranger' : 'malgache';
                        const displayedUnitPrice = option.pricesByQuantity?.[quantity]
                          ?? option.pricesByQuantity?.[1]
                          ?? option.pricesByOrigin?.[displayedOrigin]
                          ?? option.unitPriceAr;
                        const originRateLabel = displayedOrigin === 'malgache'
                          ? 'origin.malgacheRate'
                          : 'origin.etrangerRate';

                        return (
                          <label key={option.slug} className="block min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isOptionSelected}
                              onChange={() => handleToggleOption(option)}
                              className="peer sr-only"
                            />
                            <span
                              className={`flex min-w-0 items-center justify-between gap-2 break-words rounded-xl border px-3 py-2 text-left text-xs transition-all duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-secondary/40 min-[425px]:py-2.5 min-[425px]:text-sm ${isOptionSelected
                                ? 'border-secondary bg-secondary/5 text-primary shadow-sm'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-secondary/60 hover:text-secondary'
                                }`}
                            >
                              <span className="min-w-0">
                                  <span className="block">
                                    {label(option.labelKey)}{displayedUnitPrice ? ` : ${formaterNombre(displayedUnitPrice)} Ar${option.unitPriceSuffixKey ? ` ${t(option.unitPriceSuffixKey as never)}` : ''}` : ''}
                                    {option.pricesByOrigin && (
                                      <span className="ml-1 inline-block text-[10px] font-medium text-secondary">
                                        ({t(originRateLabel)})
                                      </span>
                                    )}
                                  </span>
                              </span>
                              <span className="flex shrink-0 items-center gap-2">
                                {option.quantityAware && (
                                  <>
                                    {option.quantityOptions ? (
                                      <select
                                        value={quantity}
                                        onChange={(event) =>
                                          handleQuantityChange(
                                            option.slug,
                                            Number(event.target.value),
                                            option.quantityOptions,
                                          )
                                        }
                                        onClick={(event) =>
                                          event.preventDefault()
                                        }
                                        aria-label={`${label(option.labelKey)} ${t('form.quantity')}`}
                                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-center text-xs text-primary outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                                      >
                                        {option.quantityOptions.map(
                                          (quantityOption) => (
                                            <option
                                              key={quantityOption}
                                              value={quantityOption}
                                            >
                                              {quantityOption}
                                            </option>
                                          ),
                                        )}
                                      </select>
                                    ) : (
                                      <input
                                        type="number"
                                        min={1}
                                        max={option.pricesByQuantity ? 3 : 100}
                                        value={quantity}
                                        onChange={(event) => handleQuantityChange(option.slug, Number(event.target.value))}
                                        onClick={(event) => event.preventDefault()}
                                        aria-label={`${label(option.labelKey)} ${courierTranslation('copy')}`}
                                        className="w-14 rounded-lg border border-slate-200 bg-white pl-4 pr-2 py-1 text-center text-xs text-primary outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                                      />
                                    )}
                                  </>
                                )}
                                <span
                                  aria-hidden="true"
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${isOptionSelected
                                    ? 'border-secondary bg-secondary text-white'
                                    : 'border-slate-300 bg-white text-transparent'
                                    }`}
                                >
                                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                                </span>
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {currentCategory?.key === 'recruitment' && (
                    <Link
                      href="/recrutement"
                      className="mt-4 inline-flex items-center gap-2 rounded-lg bg-secondary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-secondary/90"
                    >
                      {t('viewRecruitment')}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}

                  {currentCategory?.key === 'courier' &&
                    REQUEST_CATALOG.find((category) => category.key === 'courier')?.options.some(
                      (option) => form.requestSlugs.includes(option.slug),
                    ) && (
                      <button
                        type="button"
                        onClick={handlePayCourierDirectly}
                        disabled={!isHydrated}
                        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-secondary px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-secondary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                      >
                        {t('form.payDirectly')}
                        <BanknoteArrowUp className="h-6 w-6" />
                      </button>
                    )}

                  {/* Summary of checked requests (all categories combined) */}
                  {form.requestSlugs.length > 0 && (
                    <section className="mt-4 space-y-3" aria-label={t('form.requestType')}>
                      <p className="font-medium text-slate-500 underline mt-8">{globalTranslation('recapitulation')}</p>
                      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                        <table className="w-full min-w-[640px] text-left text-sm text-primary">
                          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                              <th scope="col" className="px-4 py-3 font-semibold">{t('form.label')}</th>
                              {hasQuantityAwareOptions && (
                                <th scope="col" className="px-4 py-3 text-right font-semibold">
                                  {t('form.quantity')}
                                </th>
                              )}
                              <th scope="col" className="px-4 py-3 text-right font-semibold">{t('form.unitPrice')}</th>
                              <th scope="col" className="px-4 py-3 text-right font-semibold">{t('form.lineTotal')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {selectedOptions.map((option) => {
                              const quantity = form.quantities[option.slug] ?? 1;
                              const unitPrice = getOptionUnitPrice(option, quantity, origin);
                              const totalPrice = getOptionTotalPrice(option, quantity, origin);

                              return (
                                <tr key={option.slug}>
                                  <td className="px-4 py-3 font-medium">{label(option.labelKey)}</td>
                                  {hasQuantityAwareOptions && (
                                    <td className="px-4 py-3 text-right">
                                      {option.quantityAware
                                        ? quantity
                                        : null}
                                    </td>
                                  )}
                                  {unitPrice === null || totalPrice === null || unitPrice === 0 || totalPrice === 0 ? (
                                    <td colSpan={2} className="px-4 py-3 text-right font-medium text-slate-500">
                                      {t('form.priceToBeProvided')}
                                    </td>
                                  ) : (
                                    <>
                                      <td className="px-4 py-3 text-right">
                                        {formaterNombre(unitPrice)} Ar
                                        {option.unitPriceSuffixKey
                                          ? ` ${t(option.unitPriceSuffixKey as never)}`
                                          : ''}
                                      </td>
                                      <td className="px-4 py-3 text-right font-semibold">{formaterNombre(totalPrice)} Ar</td>
                                    </>
                                  )}
                                </tr>
                              );
                            })}
                            {form.domiciliationDuration && (
                              <tr>
                                <td className="px-4 py-3 font-medium">
                                  {t(
                                    form.domiciliationDuration === '6'
                                      ? 'form.domiciliationSixMonths'
                                      : 'form.domiciliationTwelveMonths',
                                  )}
                                </td>
                                {hasQuantityAwareOptions && (
                                  <td className="px-4 py-3 text-right" />
                                )}
                                <td className="px-4 py-3 text-right">
                                  {formaterNombre(
                                    DOMICILIATION_PRICES[
                                      form.domiciliationDuration
                                    ],
                                  )}{' '}
                                  Ar
                                </td>
                                <td className="px-4 py-3 text-right font-semibold">
                                  {formaterNombre(
                                    DOMICILIATION_PRICES[
                                      form.domiciliationDuration
                                    ],
                                  )}{' '}
                                  Ar
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                      {(() => {
                        const total = selectedOptions.reduce((sum, option) => {
                          const quantity = form.quantities[option.slug] ?? 1;
                          return sum + (getOptionTotalPrice(option, quantity, origin) ?? 0);
                        }, form.domiciliationDuration
                          ? DOMICILIATION_PRICES[form.domiciliationDuration]
                          : 0);
                        const hasUnpricedOptions = selectedOptions.some((option) => {
                          const quantity = form.quantities[option.slug] ?? 1;
                          return getOptionTotalPrice(option, quantity, origin) === null;
                        });

                        return (
                          <div className="flex flex-col gap-1 rounded-xl bg-secondary/5 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                            <span className="font-semibold text-primary">{t('form.selectedItemsTotal')}</span>
                            <span className="font-bold text-primary">
                              {total === 0 ? (
                                t('form.priceToBeProvided')
                              ) : (
                                <>
                                  {formaterNombre(total)} Ar
                                  {hasUnpricedOptions && (
                                    <span className="ml-1 text-xs font-normal text-slate-500">
                                      ({t('form.excludingUnpricedItems')})
                                    </span>
                                  )}
                                </>
                              )}
                            </span>
                          </div>
                        );
                      })()}
                      <p className="flex gap-3 rounded-sm bg-blue-50 p-4 text-sm text-slate-500">
                        <Info className="h-5 w-5 shrink-0" />
                        {globalTranslation('priceInfo')}
                      </p>
                    </section>
                  )}

                  {fieldErrors.requestType && <p className="mt-2 text-xs text-red-600">{fieldErrors.requestType}</p>}
                </fieldset>

                {showRegisteredOffice && (
                  <fieldset className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 min-[425px]:p-4 md:col-span-2">
                    <legend className="px-1 text-sm font-semibold text-primary">
                      {t('form.RegisteredOffice')}
                    </legend>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {(['6', '12'] as const).map((duration) => {
                        const selected =
                          form.domiciliationDuration === duration;
                        return (
                          <label
                            key={duration}
                            className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 text-sm transition ${selected
                              ? 'border-secondary bg-secondary/5 text-primary'
                              : 'border-slate-200 text-slate-700 hover:border-secondary/60'
                              }`}
                          >
                            <input
                              type="radio"
                              name="domiciliationDuration"
                              value={duration}
                              checked={selected}
                              onChange={() =>
                                handleDomiciliationDurationChange(duration)
                              }
                              className="h-4 w-4 accent-secondary"
                            />
                            <span className="font-medium">
                              {t(
                                duration === '6'
                                  ? 'form.domiciliationSixMonths'
                                  : 'form.domiciliationTwelveMonths',
                              )}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                )}


                <label className="block min-w-0 md:col-span-2">
                  <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-primary">
                    <MessageSquareText className="h-4 w-4 shrink-0 text-secondary" />
                    {t('form.message')}
                  </span>
                  <textarea
                    value={form.message}
                    onChange={(event) => handleInputChange('message', event.target.value)}
                    rows={6}
                    maxLength={1200}
                    placeholder={t('form.messagePlaceholder')}
                    className={`${INPUT_BASE} ${INPUT_OK} min-[425px]:min-h-[12rem]`}
                  />
                </label>

                {/* reCAPTCHA: fixed 304px width -> scaled down on very small screens */}
                <div className="min-w-0 md:col-span-2">
                  <div className="max-w-full overflow-hidden">
                    <div className="origin-top-left scale-[0.84] min-[375px]:scale-100">
                      <ReCAPTCHA
                        ref={recaptchaRef}
                        sitekey={process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY!}
                        onChange={() => setCaptchaError(null)}
                      />
                    </div>
                  </div>
                  {captchaError && <p className="mt-2 text-xs text-red-600">{captchaError}</p>}
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div />

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-secondary px-6 py-3 text-sm font-semibold text-white transition hover:bg-secondary/90 disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
                >
                  {isSubmitting ? t('form.submitting') : t('form.submit')}
                  {!isSubmitting && <ArrowRight className="h-4 w-4" />}
                </button>
              </div>
            </form>

            {error && (
              <div
                role="alert"
                className="mt-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-3 text-red-700 min-[425px]:p-4"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold">{t('errors.title')}</p>
                  <p className="break-words text-sm">{error}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
