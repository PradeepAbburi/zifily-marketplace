import {
  Armchair,
  Baby,
  Bike,
  BookOpen,
  Briefcase,
  Building2,
  Camera,
  Car,
  Dumbbell,
  Gamepad2,
  Gem,
  Hammer,
  Layers,
  Music,
  Package,
  PawPrint,
  Shirt,
  Smartphone,
  Trees,
  Tv,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export type MarketplaceCategoryKey =
  | 'All'
  | 'properties'
  | 'electronics'
  | 'automobiles'
  | 'bikes'
  | 'furniture'
  | 'fashion'
  | 'appliances'
  | 'jobs'
  | 'pets'
  | 'kids'
  | 'sports'
  | 'books'
  | 'music'
  | 'cameras'
  | 'tools'
  | 'gaming'
  | 'collectibles'
  | 'garden'
  | 'services'
  | 'other';

export type MarketplaceCategoryMeta = {
  key: MarketplaceCategoryKey;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  gradient: string;
  accentColor: string;
  specLabels: string[];
  tagline: string;
};

export const MARKETPLACE_CATEGORIES: MarketplaceCategoryMeta[] = [
  {
    key: 'All',
    label: 'All',
    shortLabel: 'All',
    icon: Layers,
    gradient: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
    accentColor: '#5b9bd5',
    specLabels: ['Brand / Detail', 'Condition Note', 'Delivery'],
    tagline: 'Browse everything listed across the marketplace',
  },
  {
    key: 'properties',
    label: 'Properties',
    shortLabel: 'Properties',
    icon: Building2,
    gradient: 'linear-gradient(135deg, #1e3a5f 0%, #0f1f36 100%)',
    accentColor: '#60a5fa',
    specLabels: ['Bedrooms', 'Property Type', 'Tenure / Let'],
    tagline: 'Homes, flats, studios, land & commercial spaces',
  },
  {
    key: 'electronics',
    label: 'Electronics',
    shortLabel: 'Electronics',
    icon: Smartphone,
    gradient: 'linear-gradient(135deg, #1d3557 0%, #101d33 100%)',
    accentColor: '#38bdf8',
    specLabels: ['Brand', 'Model / Storage', 'Warranty'],
    tagline: 'Phones, laptops, tablets, audio & accessories',
  },
  {
    key: 'automobiles',
    label: 'Automobiles',
    shortLabel: 'Autos',
    icon: Car,
    gradient: 'linear-gradient(135deg, #3b1f2b 0%, #1d1018 100%)',
    accentColor: '#f87171',
    specLabels: ['Year', 'Mileage', 'Fuel / Gearbox'],
    tagline: 'Cars, vans, commercial vehicles & auto parts',
  },
  {
    key: 'bikes',
    label: 'Bikes & Cycling',
    shortLabel: 'Bikes',
    icon: Bike,
    gradient: 'linear-gradient(135deg, #33202a 0%, #1a1016 100%)',
    accentColor: '#fb7185',
    specLabels: ['Brand / Model', 'Frame / CC', 'Year'],
    tagline: 'Motorbikes, scooters, e-bikes & bicycles',
  },
  {
    key: 'furniture',
    label: 'Furniture & Home',
    shortLabel: 'Furniture',
    icon: Armchair,
    gradient: 'linear-gradient(135deg, #3a2d1d 0%, #1c160e 100%)',
    accentColor: '#fbbf24',
    specLabels: ['Material', 'Dimensions', 'Delivery / Pickup'],
    tagline: 'Sofas, tables, lighting, rugs & decor',
  },
  {
    key: 'fashion',
    label: 'Fashion',
    shortLabel: 'Fashion',
    icon: Shirt,
    gradient: 'linear-gradient(135deg, #342142 0%, #1a1023 100%)',
    accentColor: '#c084fc',
    specLabels: ['Size', 'Brand', 'Colour'],
    tagline: 'Clothing, footwear, bags, watches & accessories',
  },
  {
    key: 'appliances',
    label: 'Appliances',
    shortLabel: 'Appliances',
    icon: Tv,
    gradient: 'linear-gradient(135deg, #1e3a3a 0%, #0f1e1e 100%)',
    accentColor: '#2dd4bf',
    specLabels: ['Brand', 'Model / Spec', 'Age'],
    tagline: 'TVs, kitchenware, washers, fridges & vacuums',
  },
  {
    key: 'jobs',
    label: 'Jobs',
    shortLabel: 'Jobs',
    icon: Briefcase,
    gradient: 'linear-gradient(135deg, #1e2d40 0%, #0f1722 100%)',
    accentColor: '#60a5fa',
    specLabels: ['Role Type', 'Pay / Salary', 'Schedule'],
    tagline: 'Full-time, part-time, freelance & local job openings',
  },
  {
    key: 'pets',
    label: 'Pets & Accessories',
    shortLabel: 'Pets',
    icon: PawPrint,
    gradient: 'linear-gradient(135deg, #3b2a1e 0%, #1e150f 100%)',
    accentColor: '#f59e0b',
    specLabels: ['Pet / Item Type', 'Age / Size', 'Includes'],
    tagline: 'Pet supplies, cages, beds, carriers & accessories',
  },
  {
    key: 'kids',
    label: 'Kids & Baby',
    shortLabel: 'Kids',
    icon: Baby,
    gradient: 'linear-gradient(135deg, #3d2438 0%, #1e121c 100%)',
    accentColor: '#f472b6',
    specLabels: ['Age Group', 'Brand', 'Safety / Condition'],
    tagline: 'Prams, cots, toys, clothes & baby gear',
  },
  {
    key: 'sports',
    label: 'Sports & Hobbies',
    shortLabel: 'Sports',
    icon: Dumbbell,
    gradient: 'linear-gradient(135deg, #1b3b2b 0%, #0d1f16 100%)',
    accentColor: '#34d399',
    specLabels: ['Brand', 'Size / Weight', 'Usage'],
    tagline: 'Gym gear, rackets, camping & outdoor equipment',
  },
  {
    key: 'books',
    label: 'Books & Media',
    shortLabel: 'Books',
    icon: BookOpen,
    gradient: 'linear-gradient(135deg, #2d2d44 0%, #161623 100%)',
    accentColor: '#818cf8',
    specLabels: ['Author / Format', 'Edition', 'Language'],
    tagline: 'Books, vinyl records, textbooks & board games',
  },
  {
    key: 'music',
    label: 'Music & Instruments',
    shortLabel: 'Music',
    icon: Music,
    gradient: 'linear-gradient(135deg, #2f2042 0%, #171021 100%)',
    accentColor: '#a78bfa',
    specLabels: ['Brand / Maker', 'Instrument / Gear', 'Case Included'],
    tagline: 'Guitars, keyboards, DJ decks, amps & studio gear',
  },
  {
    key: 'cameras',
    label: 'Cameras & Optics',
    shortLabel: 'Cameras',
    icon: Camera,
    gradient: 'linear-gradient(135deg, #1f333d 0%, #0f191f 100%)',
    accentColor: '#38bdf8',
    specLabels: ['Brand / Mount', 'Shutter / Spec', 'Accessories'],
    tagline: 'DSLRs, mirrorless bodies, lenses, drones & tripods',
  },
  {
    key: 'tools',
    label: 'Tools & Machinery',
    shortLabel: 'Tools',
    icon: Hammer,
    gradient: 'linear-gradient(135deg, #3a2e1f 0%, #1d170f 100%)',
    accentColor: '#fb923c',
    specLabels: ['Brand', 'Power / Voltage', 'Batteries'],
    tagline: 'Drills, saws, workshop gear & industrial equipment',
  },
  {
    key: 'gaming',
    label: 'Gaming & Consoles',
    shortLabel: 'Gaming',
    icon: Gamepad2,
    gradient: 'linear-gradient(135deg, #232042 0%, #121021 100%)',
    accentColor: '#818cf8',
    specLabels: ['Platform', 'Storage / Edition', 'Controllers / Games'],
    tagline: 'PlayStation, Xbox, Nintendo, PC rigs & games',
  },
  {
    key: 'collectibles',
    label: 'Collectibles',
    shortLabel: 'Collectibles',
    icon: Gem,
    gradient: 'linear-gradient(135deg, #3f2839 0%, #1f131d 100%)',
    accentColor: '#f472b6',
    specLabels: ['Era / Year', 'Authenticity', 'Rarity'],
    tagline: 'Art, antiques, trading cards & vintage pieces',
  },
  {
    key: 'garden',
    label: 'Garden & DIY',
    shortLabel: 'Garden',
    icon: Trees,
    gradient: 'linear-gradient(135deg, #1d3622 0%, #0e1c11 100%)',
    accentColor: '#4ade80',
    specLabels: ['Brand', 'Power / Type', 'Dimensions'],
    tagline: 'Mowers, patio sets, plants, fencing & outdoor DIY',
  },
  {
    key: 'services',
    label: 'Services',
    shortLabel: 'Services',
    icon: Wrench,
    gradient: 'linear-gradient(135deg, #263238 0%, #12181b 100%)',
    accentColor: '#94a3b8',
    specLabels: ['Availability', 'Rate / Format', 'Coverage'],
    tagline: 'Local skills, repairs, tutoring & freelance help',
  },
  {
    key: 'other',
    label: 'Other',
    shortLabel: 'Other',
    icon: Package,
    gradient: 'linear-gradient(135deg, #27272a 0%, #141416 100%)',
    accentColor: '#a1a1aa',
    specLabels: ['Brand / Maker', 'Specification', 'Pickup / Post'],
    tagline: 'Everything else you want to buy or sell online',
  },
];

export const SELLABLE_CATEGORIES = MARKETPLACE_CATEGORIES.filter(
  (c): c is MarketplaceCategoryMeta & { key: Exclude<MarketplaceCategoryKey, 'All'> } =>
    c.key !== 'All'
);

export const BROWSE_PRIMARY_CATEGORY_KEYS: MarketplaceCategoryKey[] = [
  'properties',
  'electronics',
  'automobiles',
  'furniture',
  'fashion',
  'services',
  'sports',
  'pets',
];

export const BROWSE_CATEGORY_GROUP_MAP: Partial<
  Record<MarketplaceCategoryKey, MarketplaceCategoryKey[]>
> = {
  electronics: ['electronics', 'gaming'],
  automobiles: ['automobiles', 'bikes'],
  furniture: ['furniture', 'appliances'],
  services: ['jobs', 'services'],
};

const BROWSE_LABEL_OVERRIDES: Partial<
  Record<MarketplaceCategoryKey, { label: string; shortLabel: string }>
> = {
  electronics: { label: 'Tech & Gaming', shortLabel: 'Tech' },
  automobiles: { label: 'Autos & Bikes', shortLabel: 'Autos' },
  furniture: { label: 'Home & Appliances', shortLabel: 'Home' },
  services: { label: 'Jobs & Services', shortLabel: 'Jobs & Svcs' },
};

export const BROWSE_MARKETPLACE_CATEGORIES: MarketplaceCategoryMeta[] = [
  'All' as const,
  ...BROWSE_PRIMARY_CATEGORY_KEYS,
  'other' as const,
].map((key) => {
  const base =
    MARKETPLACE_CATEGORIES.find((c) => c.key === key) ||
    MARKETPLACE_CATEGORIES[MARKETPLACE_CATEGORIES.length - 1];
  const override = BROWSE_LABEL_OVERRIDES[key];
  return override ? { ...base, ...override } : base;
});

export const CATEGORY_SUBCATEGORIES: Record<
  Exclude<MarketplaceCategoryKey, 'All'>,
  string[]
> = {
  properties: [
    'Houses',
    'Flats & Apartments',
    'Rooms & Shared',
    'Commercial Space',
    'Land & Parking',
    'Short Lets',
  ],
  electronics: [
    'Smartphones',
    'Laptops & PCs',
    'Tablets & E-Readers',
    'Audio & Headphones',
    'Wearables & Smartwatches',
    'Accessories & Parts',
  ],
  gaming: [
    'PlayStation',
    'Xbox',
    'Nintendo Switch',
    'Gaming PCs & GPUs',
    'VR & Handhelds',
    'Games & Controllers',
  ],
  automobiles: [
    'Hatchbacks & Saloons',
    'SUVs & 4x4',
    'Vans & Commercial',
    'Electric & Hybrid',
    'Classic Cars',
    'Car Parts & Tyres',
  ],
  bikes: [
    'Road & Gravel Bikes',
    'Mountain Bikes',
    'Electric Bikes',
    'Motorbikes & Scooters',
    'Kids & BMX Bikes',
    'Helmets & Gear',
  ],
  furniture: [
    'Sofas & Armchairs',
    'Beds & Mattresses',
    'Tables & Desks',
    'Wardrobes & Storage',
    'Lighting & Mirrors',
    'Rugs & Decor',
  ],
  appliances: [
    'TVs & Home Cinema',
    'Fridges & Freezers',
    'Washing & Drying',
    'Cookers & Microwaves',
    'Coffee & Kitchen',
    'Vacuums & Air Care',
  ],
  fashion: [
    "Women's Clothing",
    "Men's Clothing",
    'Shoes & Trainers',
    'Bags & Luggage',
    'Watches & Jewellery',
    'Coats & Jackets',
  ],
  services: [
    'Home Repairs & Trades',
    'Cleaning & Moving',
    'Tech & Design',
    'Tutoring & Coaching',
    'Events & Photo',
    'Auto & Mechanics',
  ],
  jobs: [
    'Full-Time Roles',
    'Part-Time & Shift',
    'Freelance & Contract',
    'Hospitality & Retail',
    'Trades & Driving',
    'Internships',
  ],
  sports: [
    'Gym & Weights',
    'Running & Cycling',
    'Camping & Hiking',
    'Football & Team',
    'Racket & Golf',
    'Water & Winter',
  ],
  pets: [
    'Beds, Crates & Cages',
    'Leads & Harnesses',
    'Aquariums & Reptile',
    'Pet Food & Care',
    'Toys & Scratchers',
    'Carriers & Strollers',
  ],
  kids: [
    'Prams & Pushchairs',
    'Cots & Nursery',
    'Car Seats',
    'Toys & Games',
    'Kids Clothing',
    'Feeding & Safety',
  ],
  books: [
    'Fiction & Novels',
    'Textbooks & Study',
    'Comics & Manga',
    'Vinyl & CDs',
    'DVDs & Blu-ray',
    'Board Games',
  ],
  music: [
    'Guitars & Bass',
    'Keyboards & Pianos',
    'Drums & Percussion',
    'DJ & Studio Gear',
    'Amps & Pedals',
    'Brass & Wind',
  ],
  cameras: [
    'Mirrorless & DSLRs',
    'Lenses & Filters',
    'Drones & Action Cams',
    'Tripods & Lighting',
    'Binoculars & Optics',
    'Film Cameras',
  ],
  tools: [
    'Cordless Power Tools',
    'Hand Tools',
    'Saws & Woodworking',
    'Ladders & Access',
    'Generators & Compressors',
    'Tool Storage',
  ],
  collectibles: [
    'Trading Cards',
    'Coins & Stamps',
    'Antiques & Silver',
    'Fine Art & Prints',
    'Vintage Memorabilia',
    'Models & Figures',
  ],
  garden: [
    'Mowers & Strimmers',
    'Patio Furniture',
    'BBQs & Firepits',
    'Plants & Pots',
    'Sheds & Greenhouses',
    'Fencing & Decking',
  ],
  other: [
    'Office Supplies',
    'Health & Beauty',
    'Event Tickets',
    'Crafts & Sewing',
    'Wholesale & Job Lots',
    'Miscellaneous',
  ],
};

export function getSubcategoriesForCategory(key?: MarketplaceCategoryKey): string[] {
  if (!key || key === 'All') return [];
  return CATEGORY_SUBCATEGORIES[key] || CATEGORY_SUBCATEGORIES.other;
}

export type ListingCondition = 'New' | 'Like New' | 'Good' | 'Fair' | 'For Parts' | 'N/A';

export const LISTING_CONDITIONS: ListingCondition[] = [
  'New',
  'Like New',
  'Good',
  'Fair',
  'For Parts',
  'N/A',
];

export type ListingStatus = 'active' | 'reserved' | 'sold';
export type ListingCoverageMode = 'radius' | 'country' | 'online';

export type MarketplaceListing = {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerEmail?: string;
  sellerAvatarColor?: string;
  sellerVerified?: boolean;
  title: string;
  description: string;
  category: Exclude<MarketplaceCategoryKey, 'All'>;
  condition: ListingCondition;
  priceGBP: number;
  negotiable: boolean;
  status: ListingStatus;
  images: string[];
  specs: { label: string; value: string }[];
  locationLabel: string;
  city: string;
  lat?: number;
  lng?: number;
  coverageMode: ListingCoverageMode;
  radiusKm: number;
  enquiryCount?: number;
  createdAtMs: number;
  updatedAtMs: number;
  createdAtLabel?: string;
};

export type ListingEnquiryPayload = {
  listingId: string;
  listingTitle: string;
  category: string;
  priceGBP: number;
  negotiable?: boolean;
  offerPriceGBP?: number;
  imageUrl?: string;
  locationLabel?: string;
  condition?: string;
  sellerId: string;
  sellerName: string;
  status?: ListingStatus;
};

export type MarketplacePriceRange = 'all' | 'under-50' | '50-500' | '500-5000' | '5000-plus';
export type MarketplaceSortBy = 'newest' | 'price-asc' | 'price-desc';

export type MarketplaceFilterState = {
  category: MarketplaceCategoryKey;
  subcategory: string;
  condition: 'All' | ListingCondition;
  priceRange: MarketplacePriceRange;
  sortBy: MarketplaceSortBy;
};

export const INITIAL_MARKETPLACE_FILTERS: MarketplaceFilterState = {
  category: 'All',
  subcategory: 'All',
  condition: 'All',
  priceRange: 'all',
  sortBy: 'newest',
};

export function getCategoryMeta(key?: string): MarketplaceCategoryMeta {
  return (
    MARKETPLACE_CATEGORIES.find((c) => c.key === key) ||
    MARKETPLACE_CATEGORIES[MARKETPLACE_CATEGORIES.length - 1]
  );
}

export function formatPriceGBP(priceGBP: number): string {
  const safe = Number.isFinite(priceGBP) && priceGBP >= 0 ? priceGBP : 0;
  if (safe === 0) return 'Free';
  const hasDecimals = safe % 1 !== 0;
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function calcListingDistanceKm(
  listing: MarketplaceListing,
  refLat?: number,
  refLng?: number
): number | null {
  if (
    typeof refLat === 'number' &&
    typeof refLng === 'number' &&
    typeof listing.lat === 'number' &&
    typeof listing.lng === 'number'
  ) {
    return haversineKm(refLat, refLng, listing.lat, listing.lng);
  }
  return null;
}

export function isListingAvailableAtLocation(
  listing: MarketplaceListing,
  activeLat?: number,
  activeLng?: number,
  activeRadiusKm?: number,
  activeCity?: string
): boolean {
  if (listing.coverageMode === 'online' || listing.coverageMode === 'country') {
    return true;
  }
  const dist = calcListingDistanceKm(listing, activeLat, activeLng);
  if (dist !== null) {
    const allowedRadius = Math.max(listing.radiusKm || 25, activeRadiusKm || 25, 25);
    return dist <= allowedRadius;
  }
  if (activeCity && listing.city) {
    return listing.city.trim().toLowerCase() === activeCity.trim().toLowerCase();
  }
  return true;
}

export function getListingLocationLabel(listing: MarketplaceListing): string {
  if (listing.coverageMode === 'online') return 'Nationwide Delivery / Online';
  if (listing.coverageMode === 'country') return `${listing.city || 'UK'} · Ships Nationwide`;
  return listing.locationLabel || listing.city || 'UK';
}
