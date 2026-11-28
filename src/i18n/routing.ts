
import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['fr', 'en'],
  defaultLocale: 'fr',
  localeDetection: false,
  pathnames: {
    '/': '/',
    '/a-propos': {
      fr: '/a-propos',
      en: '/about'
    },
    '/contact': {
      fr: '/contact',
      en: '/contact'
    },
    '/devis': {
      fr: '/devis',
      en: '/quote'
    },
    '/panier-coursier': {
      fr: '/panier-coursier',
      en: '/courier-cart'
    },
    '/panier-coursier/paiement': {
      fr: '/panier-coursier/paiement',
      en: '/courier-cart/payment'
    },
    '/panier-coursier/coordonnees': {
      fr: '/panier-coursier/coordonnees',
      en: '/courier-cart/customer-details'
    },
    '/creation': {
      fr: '/creation',
      en: '/creation'
    },
    '/creation-entreprise-individuelle': {
      fr: '/creation-entreprise-individuelle',
      en: '/sole-proprietorship-creation'
    },
    '/creation-societe-sarl-sarlu': {
      fr: '/creation-societe-sarl-sarlu',
      en: '/sarl-sarlu-company-creation'
    },
    '/creation-ong-association': {
      fr: '/creation-ong-association',
      en: '/ngo-association-creation'
    },
    '/location-salle-reunion': {
      fr: '/location-salle-reunion',
      en: '/meeting-room-rental'
    },
    '/conseil-assistance': {
      fr: '/conseil-assistance',
      en: '/advice-assistance'
    },
    '/gamme-de-services': {
      fr: '/gamme-de-services',
      en: '/range-of-service'
    },
    '/service-coursier': {
      fr: '/service-coursier',
      en: '/courier-services'
    },
    '/domiciliation': {
      fr: '/domiciliation',
      en: '/domiciliation'
    },
    '/mentions-legales': {
      fr: '/mentions-legales',
      en: '/legal-notice'
    },
    '/recrutement': {
      fr: '/recrutement',
      en: '/recruitment'
    },
    '/redaction-documents-administratifs': {
      fr: '/redaction-documents-administratifs',
      en: '/drafting-administrative document'
    },
    '/recuperation-diplome-releves': {
      fr: '/recuperation-diplome-releves',
      en: '/diploma-and-transcript-collection'
    },
    '/recuperation-traduction-document': {
      fr: '/recuperation-traduction-document',
      en: '/recovery-translation-retrieval'
    },
    '/certificat-consommabilite-et-mise-en-commerce': {
      fr: '/certificat-consommabilite-et-mise-en-commerce',
      en: '/certificate-of-market-authorization'
    },
    '/creation-sa-sau-sci': {
      fr: '/creation-sa-sau-sci',
      en: '/creation-sa-sau-sci'
    },
    '/creation-agence-de-voyage': {
      fr: '/creation-agence-de-voyage',
      en: '/travel-agency-creation'
    },
    '/demande-agrement-vanille-girofle': {
      fr: '/demande-agrement-vanille-girofle',
      en: '/request-for-vanilla-and-clove-approval'
    },
    '/creation-hotel-restaurant': {
      fr: '/creation-hotel-restaurant',
      en: '/hotel-and-restaurant-creation'
    },
    '/creation-grossiste': {
      fr: '/creation-grossiste',
      en: '/wholesale-design'
    },
    '/attestation-declaration-de-mine': {
      fr: '/attestation-declaration-de-mine',
      en: '/mine-declaration-certificate'
    },
    '/creation-association-cultuelle': {
      fr: '/creation-association-cultuelle',
      en: '/establishment-of-religious-association'
    },
    '/toutes-autres-recuperations-et-certifications': {
      fr: '/toutes-autres-recuperations-et-certifications',
      en: '/all-other-recoveries-and-certifications'
    },
    '/service-juridique': {
      fr: '/service-juridique',
      en: '/legal-department'
    },
    '/redaction-contrat-travail-bail-prestation': {
      fr: '/redaction-contrat-travail-bail-prestation',
      en: '/drafting-work-contract-lease-service'
    },
    '/conseil-juridique': {
      fr: '/conseil-juridique',
      en: '/legal-consulting'
    },
    '/etablissement-reglement-interieur': {
      fr: '/etablissement-reglement-interieur',
      en: '/internal-regulations'
    },
    '/irsa-declaration': {
      fr: '/irsa-declaration',
      en: '/irsa-declaration'
    },
    '/assistance-procedure-licenciement': {
      fr: '/assistance-procedure-licenciement',
      en: '/dismissal-assistance'
    },
    '/droit-du-travail': {
      fr: '/droit-du-travail',
      en: '/labor-law'
    },
    '/location-salle': {
      fr: '/location-salle',
      en: '/room-rental'
    },
    '/salle-de-bureau': {
      fr: '/salle-de-bureau',
      en: '/office-room-rental'
    },
    '/salle-de-reunion': {
      fr: '/salle-de-reunion',
      en: '/meeting-room'
    },
    '/salle-de-formation': {
      fr: '/salle-de-formation',
      en: '/training-room'
    },
    '/formation-ressources-humaines': {
      fr: '/formation-ressources-humaines',
      en: '/human-resources-training'
    },
    '/conseil-en-creation-de-societe': {
      fr: '/conseil-en-creation-de-societe',
      en: '/company-creation-advice'
    },
    '/assistance-modification-de-societe': {
      fr: '/assistance-modification-de-societe',
      en: '/company-modification-assistance'
    },
    '/assistance-formalisation-d-entreprise': {
      fr: '/assistance-formalisation-d-entreprise',
      en: '/business-formalization-assistance'
    },
    '/consultation-strategique-pour-entrepreneurs': {
      fr: '/consultation-strategique-pour-entrepreneurs',
      en: '/strategic-consultation-for-entrepreneurs'
    },
    '/nos-packs': {
      fr: '/nos-packs',
      en: '/our-packs'
    },
  }
});