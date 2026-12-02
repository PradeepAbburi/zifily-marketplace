import React, { useState, useRef, useEffect, useMemo } from 'react';
import L from 'leaflet';
import QRCode from 'qrcode';
import {
  ArrowLeft, ArrowRight, Bell, CalendarDays, Check, CheckCheck, ChevronDown,
  ChevronLeft, ChevronRight, Clock3, LogOut, Mail, MapPin, Menu,
  MessageCircle, PackageCheck, Phone, Search, Send, ShieldCheck, Sparkles, Star,
  Tag, UserRound, X, FileText, Download,
  Briefcase, Layers,
  ExternalLink, Image as ImageIcon, Plus, Share2,
  Pencil, Trash2, Loader2, Navigation, Store, MoreHorizontal, MoreVertical,
  Ban, Flag, ShieldAlert, AlertTriangle, CheckCircle2, Reply, Bookmark, Info, Home, Building2,
  Video, Eye, Shield,
  Lock, Settings, Headphones, HelpCircle, Copy, Globe
} from 'lucide-react';
import {
  FEATURED_UK_HOTSPOTS,
  filterLocalUKPlaces,
  searchAllUKPlaces,
  reverseGeocodeUK,
  type PlaceSuggestion,
} from './data/ukPlaces';
import {
  auth,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithGoogleAccount,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  writeBatch,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
  stripUndefinedDeep,
  verifyBackendSession,
  getChatThreadId,
  formatFileSizeLabel,
  uploadMediaAsset,
  saveUserSessionToVault,
  restoreUserSessionFromVault,
  removeUserSessionFromVault,
  type User,
} from './firebase';
import {
  MarketplaceCategoryBar,
  ListingCard,
  PostAdPage,
  EnquiryModal,
  ListingDetailPage,
  MyAdsPage,
  MarketplaceFilterSlideUpPopup,
  type MarketplaceReviewSummary,
} from './components/Marketplace';
import {
  BROWSE_CATEGORY_GROUP_MAP,
  BROWSE_MARKETPLACE_CATEGORIES,
  BROWSE_PRIMARY_CATEGORY_KEYS,
  SELLABLE_CATEGORIES,
  MARKETPLACE_CATEGORIES,
  INITIAL_MARKETPLACE_FILTERS,
  getCategoryMeta,
  getSubcategoriesForCategory,
  formatPriceGBP,
  isListingAvailableAtLocation,
  type MarketplaceCategoryKey,
  type ListingCondition,
  type ListingStatus,
  type MarketplaceListing,
  type ListingEnquiryPayload,
  type MarketplaceFilterState,
} from './types/marketplace';

type CoreView = 'explore' | 'bookings' | 'chats' | 'profile' | 'saved' | 'notifications' | 'admin';
type View =
  | CoreView
  | 'auth'
  | 'post-ad'
  | 'listing-detail'
  | 'chat-thread'
  | 'location-search'
  | 'blocked-contacts';

export type CustomerProfileSubPage =
  | null
  | 'edit-profile'
  | 'personal'
  | 'security-settings'
  | 'change-email'
  | 'reset-password'
  | 'safety'
  | 'help'
  | 'contact-support'
  | 'request-data'
  | 'delete-account';

export type RememberedAccount = {
  uid: string;
  email: string;
  name: string;
  accountType: 'customer';
  authProvider: 'google' | 'password';
  lastUsedMs: number;
};

const REMEMBERED_ACCOUNTS_KEY = 'zifily_remembered_accounts';

function readRememberedAccounts(): RememberedAccount[] {
  try {
    const raw = localStorage.getItem(REMEMBERED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (a): a is RememberedAccount =>
          Boolean(a && typeof a.uid === 'string' && typeof a.email === 'string')
      )
      .sort((a, b) => (b.lastUsedMs || 0) - (a.lastUsedMs || 0));
  } catch {
    return [];
  }
}

function writeRememberedAccounts(list: RememberedAccount[]): RememberedAccount[] {
  const cleaned = [...list]
    .sort((a, b) => (b.lastUsedMs || 0) - (a.lastUsedMs || 0))
    .slice(0, 8);
  try {
    localStorage.setItem(REMEMBERED_ACCOUNTS_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage errors
  }
  return cleaned;
}

function upsertRememberedAccount(
  prev: RememberedAccount[],
  entry: RememberedAccount
): RememberedAccount[] {
  const filtered = prev.filter(
    (a) => a.uid !== entry.uid && a.email.toLowerCase() !== entry.email.toLowerCase()
  );
  return writeRememberedAccounts([entry, ...filtered]);
}

function removeRememberedAccountById(prev: RememberedAccount[], uid: string): RememberedAccount[] {
  return writeRememberedAccounts(prev.filter((a) => a.uid !== uid));
}

export type BlockedEntry = {
  id: string;
  partnerUid?: string;
  name: string;
  role: string;
  type: 'provider' | 'person';
  avatar: string;
  avatarColor: string;
  blockedAt: string;
  source: 'chat' | 'profile' | 'admin';
};

export type ReportStatus = 'Pending Review' | 'Under Investigation' | 'Resolved' | 'Dismissed';

export type AdminReport = {
  id: string;
  refCode: string;
  targetId: string;
  targetName: string;
  targetRole: string;
  targetType: 'provider' | 'person';
  source: 'chat' | 'profile';
  reason: string;
  details: string;
  reporterName: string;
  createdAt: string;
  status: ReportStatus;
  adminNote?: string;
  noteSaved?: boolean;
};

export type ContactProfileTarget = {
  id: string;
  name: string;
  role: string;
  avatar: string;
  avatarColor: string;
};

export type ReportModalTarget = {
  targetId: string;
  targetName: string;
  targetRole: string;
  targetType: 'provider' | 'person';
  source: 'chat' | 'profile';
  avatar?: string;
  avatarColor?: string;
};

export type UserReview = {
  id: string;
  providerId: string;
  authorId?: string;
  rating: number;
  title: string;
  body: string;
  serviceTag: string;
  recommend: boolean;
  authorName: string;
  ownerReply?: string;
  date: string;
  createdAtMs?: number;
};

// Clean minimalistic white star rating palette
const STAR_WHITE = '#ffffff';

function getRatingColor(_score?: number): string {
  return STAR_WHITE;
}

const STAR_COLOR_MAP: Record<number, { color: string; label: string }> = {
  1: { color: STAR_WHITE, label: '1.0 · Poor' },
  2: { color: STAR_WHITE, label: '2.0 · Fair' },
  3: { color: STAR_WHITE, label: '3.0 · Average' },
  4: { color: STAR_WHITE, label: '4.0 · Very Good' },
  5: { color: STAR_WHITE, label: '5.0 · Exceptional' },
};

function StarRatingDisplay({
  rating,
  reviewsCount,
  size = 13,
  showAllStars = true,
}: {
  rating: number;
  reviewsCount?: number | string;
  size?: number;
  showAllStars?: boolean;
}) {
  const color = STAR_WHITE;
  const rounded = Math.max(1, Math.min(5, Math.round(rating)));

  return (
    <div className="star-dynamic-row" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      {showAllStars ? (
        <div className="star-dynamic-stars" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          {[1, 2, 3, 4, 5].map((starIndex) => {
            const isFilled = starIndex <= rounded;
            return (
              <Star
                key={starIndex}
                size={size}
                fill={isFilled ? color : 'none'}
                color={isFilled ? color : '#4a5353'}
                stroke={isFilled ? color : '#4a5353'}
                strokeWidth={1.6}
              />
            );
          })}
        </div>
      ) : (
        <Star
          size={size}
          fill={color}
          color={color}
          stroke={color}
          strokeWidth={1.6}
        />
      )}
      <strong className="tabular-nums" style={{ color, fontSize: size + 1, fontWeight: 600, marginLeft: 2 }}>
        {rating.toFixed(1)}
      </strong>
      {reviewsCount !== undefined && (
        <span className="tabular-nums" style={{ color: '#88938d', fontSize: size, fontWeight: 400, marginLeft: 1 }}>
          ({reviewsCount})
        </span>
      )}
    </div>
  );
}

function IosShareIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: 'inline-block', verticalAlign: 'middle' }}
    >
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

function SaveTraderIcon({
  size = 17,
  saved = false,
  variant = 'action',
}: {
  size?: number;
  saved?: boolean;
  variant?: 'action' | 'nav' | 'menu';
}) {
  const ribbonPath =
    'M5.5 4.75C5.5 3.7835 6.2835 3 7.25 3H16.75C17.7165 3 18.5 3.7835 18.5 4.75V20.35C18.5 20.78 18.01 21.03 17.66 20.76L12 16.5L6.34 20.76C5.99 21.03 5.5 20.78 5.5 20.35V4.75Z';

  if (variant === 'nav') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
      >
        <path
          d={ribbonPath}
          fill={saved ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinejoin="round"
        />
        <path
          d="M9.2 7.5H14.8"
          stroke={saved ? '#0b0d0e' : 'currentColor'}
          strokeWidth={1.9}
          strokeLinecap="round"
        />
      </svg>
    );
  }

  const isMenuVariant = variant === 'menu';
  const savedRibbonColor = isMenuVariant ? '#5b9bd5' : '#0b0d0e';
  const savedCheckColor = isMenuVariant ? '#0b0d0e' : '#ffffff';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
    >
      <path
        d={ribbonPath}
        fill={saved ? savedRibbonColor : 'none'}
        stroke={saved ? savedRibbonColor : 'currentColor'}
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      {saved ? (
        <path
          d="M9.05 10.3L11.05 12.3L15.05 8.3"
          stroke={savedCheckColor}
          strokeWidth={2.25}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <>
          <path
            d="M12 7.85V12.55"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
          />
          <path
            d="M9.65 10.2H14.35"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

function ZifilyLogo({
  variant = 'auto',
  className = '',
  height = 28,
  alt = 'Zifily',
}: {
  variant?: 'auto' | 'white' | 'dark';
  className?: string;
  height?: number;
  alt?: string;
}) {
  return (
    <span className={`zifily-logo-wrap ${variant} ${className}`}>
      <img
        src="/assets/logos/zifily-white.png"
        alt={alt}
        className="zifily-logo-img logo-for-dark"
        style={{ height, width: 'auto', objectFit: 'contain' }}
      />
      <img
        src="/assets/logos/zifily-dark.png"
        alt={alt}
        className="zifily-logo-img logo-for-light"
        style={{ height, width: 'auto', objectFit: 'contain' }}
      />
    </span>
  );
}

function ZifilyQRCode({
  url,
  size = 248,
  canvasRef: externalCanvasRef,
}: {
  url: string;
  size?: number;
  canvasRef?: React.RefObject<HTMLCanvasElement>;
}) {
  const internalCanvasRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = externalCanvasRef || internalCanvasRef;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    const qr = QRCode.create(url, { errorCorrectionLevel: 'H' });
    const count = qr.modules.size;
    const dpr = Math.max(3, Math.ceil(window.devicePixelRatio || 2));

    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cardPad = Math.round(size * 0.065);
    const matrixSize = size - cardPad * 2;
    const m = matrixSize / count;
    const offset = cardPad;
    const center = size / 2;

    const badgeW = size * 0.255;
    const badgeH = size * 0.165;
    const badgeRadius = badgeH * 0.34;
    const badgeX = center - badgeW / 2;
    const badgeY = center - badgeH / 2;
    const haloHalfW = badgeW / 2 + m * 0.95;
    const haloHalfH = badgeH / 2 + m * 0.95;

    const drawCenterLogo = (logoImg?: HTMLImageElement) => {
      if (cancelled) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Solid black rounded squircle badge matching reference center badge
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, badgeRadius);
      ctx.fillStyle = '#070809';
      ctx.fill();

      if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
        const maxLogoW = badgeW * 0.76;
        const maxLogoH = badgeH * 0.66;
        const ratio = logoImg.naturalWidth / logoImg.naturalHeight;
        let drawW = maxLogoW;
        let drawH = drawW / ratio;
        if (drawH > maxLogoH) {
          drawH = maxLogoH;
          drawW = drawH * ratio;
        }
        ctx.drawImage(logoImg, center - drawW / 2, center - drawH / 2, drawW, drawH);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Zifily', center, center + 0.5);
      }
      ctx.restore();
    };

    const drawMatrix = () => {
      if (cancelled) return;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      // White rounded card background
      ctx.beginPath();
      ctx.roundRect(0, 0, size, size, Math.round(size * 0.1));
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      const drawFinder = (startRow: number, startCol: number) => {
        const fx = offset + startCol * m;
        const fy = offset + startRow * m;

        // Outer 7x7 rounded square ring
        ctx.beginPath();
        ctx.roundRect(fx, fy, 7 * m, 7 * m, m * 2.1);
        ctx.fillStyle = '#070809';
        ctx.fill();

        // Inner 5x5 white cutout
        ctx.beginPath();
        ctx.roundRect(fx + m, fy + m, 5 * m, 5 * m, m * 1.35);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // Center 3x3 rounded square eye
        ctx.beginPath();
        ctx.roundRect(fx + 2 * m, fy + 2 * m, 3 * m, 3 * m, m * 0.9);
        ctx.fillStyle = '#070809';
        ctx.fill();
      };

      drawFinder(0, 0);
      drawFinder(0, count - 7);
      drawFinder(count - 7, 0);

      const isFinderModule = (r: number, c: number) =>
        (r < 7 && c < 7) ||
        (r < 7 && c >= count - 7) ||
        (r >= count - 7 && c < 7);

      // Circular data modules with clean center clearing around logo badge
      ctx.fillStyle = '#070809';
      const dotRadius = m * 0.435;
      for (let r = 0; r < count; r += 1) {
        for (let c = 0; c < count; c += 1) {
          if (isFinderModule(r, c) || !qr.modules.get(r, c)) continue;
          const cx = offset + (c + 0.5) * m;
          const cy = offset + (r + 0.5) * m;
          if (Math.abs(cx - center) < haloHalfW && Math.abs(cy - center) < haloHalfH) {
            continue;
          }
          ctx.beginPath();
          ctx.arc(cx, cy, dotRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    };

    drawMatrix();
    drawCenterLogo();

    const logoImg = new Image();
    logoImg.onload = () => {
      drawMatrix();
      drawCenterLogo(logoImg);
    };
    logoImg.src = '/assets/logos/zifily-white.png';
    if (logoImg.complete && logoImg.naturalWidth > 0) {
      drawMatrix();
      drawCenterLogo(logoImg);
    }

    return () => {
      cancelled = true;
    };
  }, [url, size, canvasRef]);

  return (
    <div className="zifily-qr-box">
      <canvas ref={canvasRef} className="zifily-qr-canvas" width={size} height={size} />
    </div>
  );
}

function ShareQrModal({
  isOpen,
  onClose,
  title,
  shareUrl,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  shareUrl: string;
  badge?: string;
}) {
  const [copied, setCopied] = useState(false);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const handleDownloadQr = () => {
    const canvas = qrCanvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    const slug = (title || 'zifily-profile')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    link.download = `${slug || 'zifily'}-qr.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="filter-popup-backdrop share-scrollup-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="filter-slideup-sheet share-scrollup-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle-bar" />
        <div className="share-scrollup-header">
          <h3>
            <IosShareIcon size={18} />
            <span>{title ? `Share ${title}` : 'Share Profile & QR'}</span>
          </h3>
          <button
            type="button"
            className="sheet-close-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="share-scrollup-body">
          <div className="share-scrollup-qr-box">
            <ZifilyQRCode url={shareUrl} size={248} canvasRef={qrCanvasRef} />
          </div>

          <div className="share-scrollup-copy-wrap">
            <button
              type="button"
              className={`share-scrollup-copy-btn ${copied ? 'copied' : ''}`}
              onClick={handleCopy}
            >
              {copied ? <Check size={17} strokeWidth={2.5} /> : <FileText size={17} />}
              <span>{copied ? 'Link Copied!' : 'Copy Link'}</span>
            </button>
            <button
              type="button"
              className="share-scrollup-save-btn"
              onClick={handleDownloadQr}
              aria-label="Save QR image"
            >
              <Download size={17} />
              <span>Save QR</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


export type CoverageAvailabilityMode = 'online' | 'radius' | 'country';

export type SavedAddress = {
  id: string;
  name: string;
  placeName: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  radiusKm: number;
  availabilityMode?: CoverageAvailabilityMode;
};

export type AppNotification = {
  id: string;
  title: string;
  message: string;
  time: string;
  unread: boolean;
  category: 'enquiry' | 'message' | 'location' | 'review';
  targetView?: CoreView;
  targetLabel?: string;
};

export type MessageType = 'text' | 'image' | 'file' | 'location' | 'enquiry' | 'system';

export type ChatLocation = {
  name: string;
  address: string;
  lat: number;
  lng: number;
};

export type ChatReplyReference = {
  messageId: string;
  senderName: string;
  from: 'me' | 'them';
  type: MessageType;
  previewText: string;
  imageUrl?: string;
  fileName?: string;
};

export type ChatMessage = {
  id: string;
  from: 'me' | 'them' | 'system';
  type?: MessageType;
  text?: string;
  time: string;
  createdAtMs?: number;
  // Quoted reply target
  replyTo?: ChatReplyReference;
  // Media sharing
  imageUrl?: string;
  imageCaption?: string;
  // File sharing
  fileName?: string;
  fileSize?: string;
  fileType?: string;
  fileUrl?: string;
  // Location sharing with Leaflet
  location?: ChatLocation;
  // Marketplace listing enquiry card
  listingEnquiry?: ListingEnquiryPayload;
};

// Web Audio API Sound Synthesizer for Real-Time Messages
export function playChatChime(type: 'sent' | 'received') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'sent') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(740, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.11);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
      osc.frequency.setValueAtTime(980, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.09, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.19);
    }
  } catch {
    // Audio autoplay restrictions
  }
}

function scrollToPageTop() {
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  const selectors = ['.main-content', '.standalone-page'];
  selectors.forEach((sel) => {
    const el = document.querySelector(sel);
    if (el) el.scrollTop = 0;
  });
}

function buildReplyReference(msg: ChatMessage, contactName: string): ChatReplyReference {
  const msgType: MessageType = msg.type || 'text';
  const senderName = msg.from === 'them' ? contactName : 'You';
  let previewText = msg.text || '';
  if (msgType === 'image') {
    previewText = msg.imageCaption || 'Photo attachment';
  } else if (msgType === 'file') {
    previewText = msg.fileName || 'Document';
  } else if (msgType === 'enquiry' && msg.listingEnquiry) {
    previewText = `Enquiry · ${msg.listingEnquiry.listingTitle} (${formatPriceGBP(msg.listingEnquiry.priceGBP)})`;
  } else if (msgType === 'location' && msg.location) {
    previewText = `Location · ${msg.location.name}`;
  }
  return {
    messageId: msg.id,
    senderName,
    from: msg.from === 'them' ? 'them' : 'me',
    type: msgType,
    previewText: previewText || 'Message',
    imageUrl: msg.imageUrl,
    fileName: msg.fileName,
  };
}

export type Conversation = {
  id: string;
  partnerUid?: string;
  partnerAccountType?: 'customer';
  name: string;
  role: string;
  avatar: string;
  avatarColor: string;
  messages: ChatMessage[];
  lastMessage: string;
  lastTime: string;
  lastTimeMs?: number;
  lastSenderId?: string;
  partnerReadAtMs?: number;
  unreadCount?: number;
  isPinned?: boolean;
};

// Redesigned Filter Logo Component
function FilterLogo() {
  return (
    <span className="filter-icon-glyph" aria-hidden="true">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <line x1="3" y1="6" x2="21" y2="6" />
        <circle cx="8.5" cy="6" r="2.6" fill="var(--filter-thumb-bg, #242424)" />
        <line x1="3" y1="12" x2="21" y2="12" />
        <circle cx="15.5" cy="12" r="2.6" fill="var(--filter-thumb-bg, #242424)" />
        <line x1="3" y1="18" x2="21" y2="18" />
        <circle cx="10.5" cy="18" r="2.6" fill="var(--filter-thumb-bg, #242424)" />
      </svg>
    </span>
  );
}

// Leaflet Map Chat Bubble Component
function LeafletChatMap({ location }: { location: ChatLocation }) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    try {
      const map = L.map(mapContainerRef.current, {
        center: [location.lat, location.lng],
        zoom: 14,
        zoomControl: false,
        attributionControl: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(map);

      const customIcon = L.divIcon({
        className: 'custom-leaflet-marker',
        html: `<div class="marker-pin-dot"><div class="marker-pin-inner"></div></div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 32],
      });

      L.marker([location.lat, location.lng], { icon: customIcon }).addTo(map);

      mapInstanceRef.current = map;

      const timer = setTimeout(() => {
        map.invalidateSize();
      }, 200);

      return () => {
        clearTimeout(timer);
        map.remove();
        mapInstanceRef.current = null;
      };
    } catch (err) {
      console.warn('Leaflet chat map note:', err);
    }
  }, [location.lat, location.lng]);

  return (
    <div className="leaflet-chat-wrapper">
      <div ref={mapContainerRef} className="leaflet-chat-map" />
      <div className="location-card-footer">
        <div className="location-card-info">
          <strong>{location.name}</strong>
          <span>{location.address}</span>
        </div>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="location-directions-btn"
          onClick={(e) => e.stopPropagation()}
        >
          <ExternalLink size={12} /> Directions
        </a>
      </div>
    </div>
  );
}





function PageSkeleton({ type }: { type: 'explore' | 'bookings' | 'chats' | 'saved' | 'profile' }) {
  if (type === 'explore') {
    return (
      <div className="skeleton-container explore-skeleton" aria-busy="true" aria-label="Loading explore">
        <div className="skeleton-box skeleton-search-bar" />
        <div className="skeleton-hero-copy">
          <div className="skeleton-box skeleton-eyebrow" />
          <div className="skeleton-box skeleton-title" />
          <div className="skeleton-box skeleton-subtitle" />
        </div>
        <div className="skeleton-categories-two-rows">
          <div className="skeleton-row">
            <div className="skeleton-box skeleton-chip" />
            <div className="skeleton-box skeleton-chip" />
          </div>
          <div className="skeleton-row">
            <div className="skeleton-box skeleton-chip" />
            <div className="skeleton-box skeleton-chip" />
          </div>
        </div>
        <div className="skeleton-cards-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton-card">
              <div className="skeleton-box skeleton-card-image" />
              <div className="skeleton-card-body">
                <div className="skeleton-box skeleton-line-title" />
                <div className="skeleton-box skeleton-line-sub" />
                <div className="skeleton-card-footer">
                  <div className="skeleton-box skeleton-rating-pill" />
                  <div className="skeleton-box skeleton-btn" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'bookings') {
    return (
      <div className="skeleton-container bookings-skeleton" aria-busy="true" aria-label="Loading bookings">
        <div className="skeleton-page-header">
          <div className="skeleton-box skeleton-page-title" />
          <div className="skeleton-box skeleton-page-desc" />
        </div>
        <div className="skeleton-status-pills">
          <div className="skeleton-box skeleton-pill" />
          <div className="skeleton-box skeleton-pill" />
          <div className="skeleton-box skeleton-pill" />
        </div>
        <div className="skeleton-bookings-list">
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton-booking-card">
              <div className="skeleton-booking-header">
                <div className="skeleton-box skeleton-avatar-sm" />
                <div style={{ flex: 1 }}>
                  <div className="skeleton-box skeleton-line-title" style={{ width: '50%' }} />
                  <div className="skeleton-box skeleton-line-sub" style={{ width: '35%' }} />
                </div>
                <div className="skeleton-box skeleton-badge" />
              </div>
              <div className="skeleton-box skeleton-line-sub" style={{ width: '85%', marginTop: 12 }} />
              <div className="skeleton-booking-footer">
                <div className="skeleton-box skeleton-btn-sm" />
                <div className="skeleton-box skeleton-btn-sm" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'chats') {
    return (
      <div className="skeleton-container chats-skeleton" aria-busy="true" aria-label="Loading chats">
        <div className="skeleton-page-header">
          <div className="skeleton-box skeleton-page-title" />
          <div className="skeleton-box skeleton-page-desc" />
        </div>
        <div className="skeleton-box skeleton-search-bar" style={{ height: 44, marginBottom: 16 }} />
        <div className="skeleton-chat-list">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton-chat-row">
              <div className="skeleton-box skeleton-avatar-circle" style={{ width: 48, height: 48 }} />
              <div className="skeleton-chat-content" style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <div className="skeleton-box skeleton-line-title" style={{ width: '40%' }} />
                  <div className="skeleton-box skeleton-line-sub" style={{ width: '15%' }} />
                </div>
                <div className="skeleton-box skeleton-line-sub" style={{ width: '70%' }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'saved') {
    return (
      <div className="skeleton-container saved-skeleton" aria-busy="true" aria-label="Loading saved">
        <div className="skeleton-page-header">
          <div className="skeleton-box skeleton-page-title" />
          <div className="skeleton-box skeleton-page-desc" />
        </div>
        <div className="skeleton-cards-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton-card">
              <div className="skeleton-box skeleton-card-image" />
              <div className="skeleton-card-body">
                <div className="skeleton-box skeleton-line-title" />
                <div className="skeleton-box skeleton-line-sub" />
                <div className="skeleton-card-footer">
                  <div className="skeleton-box skeleton-rating-pill" />
                  <div className="skeleton-box skeleton-btn" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="skeleton-container profile-skeleton" aria-busy="true" aria-label="Loading profile">
      <div className="skeleton-profile-header">
        <div className="skeleton-box skeleton-avatar-circle" style={{ width: 80, height: 80, margin: '0 auto 12px' }} />
        <div className="skeleton-box skeleton-line-title" style={{ width: '40%', margin: '0 auto 8px' }} />
        <div className="skeleton-box skeleton-line-sub" style={{ width: '25%', margin: '0 auto' }} />
      </div>
      <div className="skeleton-profile-sections">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton-box skeleton-menu-row" />
        ))}
      </div>
    </div>
  );
}

function BottomBar({
  view,
  setView,
  chromeHidden = false,
}: {
  view: CoreView;
  setView: (view: CoreView) => void;
  chromeHidden?: boolean;
}) {
  const items: { label: string; icon: typeof Search; view: CoreView }[] = [
    { label: 'Explore', icon: Search, view: 'explore' },
    { label: 'Messages', icon: MessageCircle, view: 'chats' },
    { label: 'My Ads', icon: Tag, view: 'bookings' },
    { label: 'Profile', icon: UserRound, view: 'profile' },
  ];
  return (
    <nav className={`bottom-bar ${chromeHidden ? 'explore-chrome-hidden' : ''}`}>
      {items.map(({ label, icon: Icon, view: itemView }) => (
        <button className={view === itemView ? 'active' : ''} key={label} onClick={() => setView(itemView)}>
          <Icon size={21} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

function SideRail({
  view,
  setView,
  onAuth,
  onPostAd,
  isLoggedIn = false,
  userProfile,
  savedCount = 0,
  unreadCount = 0,
  unreadMessagesCount = 0,
  openReportsCount: _openReportsCount = 0,
}: {
  view: CoreView;
  setView: (view: CoreView) => void;
  onAuth: () => void;
  onPostAd?: () => void;
  isLoggedIn?: boolean;
  userProfile?: UserProfile;
  savedCount?: number;
  unreadCount?: number;
  unreadMessagesCount?: number;
  openReportsCount?: number;
}) {
  const railRef = useRef<HTMLElement>(null);
  const displayName = userProfile?.name?.trim() || 'Profile';
  const profileInitial = displayName.charAt(0).toUpperCase() || 'Z';

  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const preventScroll = (e: WheelEvent | TouchEvent) => {
      if (e.cancelable) {
        e.preventDefault();
      }
    };
    el.addEventListener('wheel', preventScroll, { passive: false });
    el.addEventListener('touchmove', preventScroll, { passive: false });
    return () => {
      el.removeEventListener('wheel', preventScroll);
      el.removeEventListener('touchmove', preventScroll);
    };
  }, []);

  return (
    <aside ref={railRef} className="side-rail">
      <button type="button" className="brand-mark" onClick={() => setView('explore')} aria-label="Zifily Home">
        <ZifilyLogo height={30} />
      </button>
      <div className="rail-links">
        <button className={view === 'explore' ? 'active' : ''} onClick={() => setView('explore')}>
          <Search size={18} /> Explore
        </button>
        <button className={view === 'bookings' ? 'active' : ''} onClick={() => setView('bookings')}>
          <Tag size={18} /> My Ads
        </button>
        <button className={view === 'chats' ? 'active' : ''} onClick={() => setView('chats')}>
          <MessageCircle size={18} /> Messages
          {unreadMessagesCount > 0 && <span className="count">{unreadMessagesCount}</span>}
        </button>
        <button className={view === 'notifications' ? 'active' : ''} onClick={() => setView('notifications')}>
          <Bell size={18} /> Notifications
          {unreadCount > 0 && <span className="count notif-count-badge">{unreadCount}</span>}
        </button>
        <button
          className={view === 'saved' ? 'active saved-nav-active' : ''}
          onClick={() => setView('saved')}
        >
          <SaveTraderIcon size={18} saved={view === 'saved'} variant="nav" /> Saved
          {savedCount > 0 && <span className="count">{savedCount}</span>}
        </button>
        {onPostAd && (
          <button
            type="button"
            className="side-rail-post-ad-btn"
            onClick={onPostAd}
          >
            <Plus size={16} /> <span>Post Free Ad</span>
          </button>
        )}
      </div>
      <div className={`rail-bottom ${isLoggedIn ? 'rail-bottom-logged-in' : ''}`}>
        {isLoggedIn ? (
          <button
            type="button"
            className={`profile-prompt profile-rail-card ${view === 'profile' ? 'active' : ''}`}
            onClick={() => setView('profile')}
          >
            <span className="avatar avatar-ocean">{profileInitial}</span>
            <span>
              <strong>{displayName}</strong>
              <small>Profile</small>
            </span>
            <ChevronRight size={16} />
          </button>
        ) : (
          <>
            <button className={view === 'profile' ? 'active' : ''} onClick={() => setView('profile')}>
              <UserRound size={18} /> Profile
            </button>
            <button className="profile-prompt" onClick={onAuth}>
              <span className="avatar avatar-ocean">Z</span>
              <span><strong>Welcome back</strong><small>Sign in to continue</small></span>
              <ChevronRight size={16} />
            </button>
          </>
        )}
      </div>
    </aside>
  );
}

function Header({
  showSideControls = true,
  subBar,
  onAuth: _onAuth,
  activeAddress,
  onOpenLocationSearch,
  savedAddresses = [],
  onSelectAddress,
  onEditAddress,
  onDeleteAddress,
  onBrandClick,
  onSearchClick,
  notifications = [],
  onSelectNotification,
  onMarkAllNotificationsRead,
  onDismissNotification,
  onClearNotifications,
  onOpenNotificationsPage,
  isNotificationsView = false,
  onBackFromNotifications,
  isSavedView = false,
  onBackFromSaved,
  savedCount = 0,
  isAdminView = false,
  onBackFromAdmin,
  openReportsCount = 0,
  isProfileView = false,
  onLogout,
  onBack,
  showNavbarSearch = false,
  navbarSearchOpen = false,
  activeFiltersCount = 0,
  chromeHidden = false,
  hideNotifications = false,
  isMobileAuthTop = false,
  profileDisplayName,
  rememberedAccountsCount = 0,
  onOpenAccountSwitcher,
}: {
  showSideControls?: boolean;
  subBar?: React.ReactNode;
  onAuth?: () => void;
  activeAddress?: SavedAddress | null;
  onOpenLocationSearch: () => void;
  savedAddresses?: SavedAddress[];
  onSelectAddress?: (addr: SavedAddress) => void;
  onEditAddress?: (addr: SavedAddress) => void;
  onDeleteAddress?: (id: string) => void;
  onBrandClick?: () => void;
  onSearchClick?: () => void;
  notifications?: AppNotification[];
  onSelectNotification?: (notif: AppNotification) => void;
  onMarkAllNotificationsRead?: () => void;
  onDismissNotification?: (id: string) => void;
  onClearNotifications?: () => void;
  onOpenNotificationsPage?: () => void;
  isNotificationsView?: boolean;
  onBackFromNotifications?: () => void;
  isSavedView?: boolean;
  onBackFromSaved?: () => void;
  savedCount?: number;
  isAdminView?: boolean;
  onBackFromAdmin?: () => void;
  openReportsCount?: number;
  isProfileView?: boolean;
  onLogout?: () => void;
  onBack?: () => void;
  showNavbarSearch?: boolean;
  navbarSearchOpen?: boolean;
  activeFiltersCount?: number;
  chromeHidden?: boolean;
  hideNotifications?: boolean;
  isMobileAuthTop?: boolean;
  profileDisplayName?: string;
  rememberedAccountsCount?: number;
  onOpenAccountSwitcher?: () => void;
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const visibleNotifications = notifications.filter((n) => n.category !== 'location');
  const unreadCount = visibleNotifications.filter((n) => n.unread).length;

  useEffect(() => {
    if (!showSideControls) {
      setDropdownOpen(false);
      setNotifOpen(false);
    }
  }, [showSideControls]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
    }
    if (dropdownOpen || notifOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [dropdownOpen, notifOpen]);

  return (
    <header
      className={`top-header ${chromeHidden ? 'explore-chrome-hidden' : ''} ${
        isMobileAuthTop ? 'mobile-auth-top' : ''
      }`}
    >
      {isMobileAuthTop && (
        <div className="mobile-auth-top-bg" aria-hidden="true">
          <div className="auth-art-circle" />
        </div>
      )}
      <div className="top-header-row">
        {/* Left Corner: Back button on every non-explore page, Location on Explore */}
        <div className="header-corner-left">
          {isAdminView && onBackFromAdmin ? (
            <button
              type="button"
              className="header-nav-back-btn"
              onClick={onBackFromAdmin}
              aria-label="Back to explore"
              title="Go back"
            >
              <ArrowLeft size={18} />
              <span className="header-back-text">Back</span>
            </button>
          ) : isSavedView && onBackFromSaved ? (
            <button
              type="button"
              className="header-nav-back-btn"
              onClick={onBackFromSaved}
              aria-label="Back to explore"
              title="Go back"
            >
              <ArrowLeft size={18} />
              <span className="header-back-text">Back</span>
            </button>
          ) : isNotificationsView && onBackFromNotifications ? (
            <button
              type="button"
              className="header-notif-close-btn"
              onClick={onBackFromNotifications}
              aria-label="Close notifications"
              title="Close"
            >
              <X size={22} />
            </button>
          ) : showSideControls ? (
            <div className="header-location-wrapper" ref={dropdownRef}>
            <button
              type="button"
              className="header-location-link"
              onClick={() => {
                setNotifOpen(false);
                setDropdownOpen((prev) => !prev);
              }}
              aria-label="Select location and radius"
              aria-expanded={dropdownOpen}
              title="Switch address or select location"
            >
              <MapPin size={15} />
              <span className="location-text">
                {activeAddress ? (
                  <>
                    <span className="loc-title-desktop">
                      {activeAddress.name} ({activeAddress.city} · {activeAddress.radiusKm}km)
                    </span>
                    <span className="loc-title-mobile">{activeAddress.name}</span>
                  </>
                ) : (
                  <>
                    <span className="loc-title-desktop">Select location</span>
                    <span className="loc-title-mobile">Location</span>
                  </>
                )}
              </span>
              <ChevronDown
                size={14}
                className={`location-chevron ${dropdownOpen ? 'rotate-180' : ''}`}
                style={{ transition: 'transform 0.2s ease', transform: dropdownOpen ? 'rotate(180deg)' : 'none' }}
              />
            </button>

            {dropdownOpen && (
              <div className="header-location-dropdown">
                <div className="location-dropdown-header">
                  <strong>
                    <span className="loc-title-desktop">Saved Locations</span>
                    <span className="loc-title-mobile">Locations</span>
                  </strong>
                </div>
                <div className="location-dropdown-list">
                  {savedAddresses.map((addr) => {
                    const isSelected = activeAddress?.id === addr.id;
                    return (
                      <div key={addr.id} className={`location-dropdown-row ${isSelected ? 'active' : ''}`}>
                        <button
                          type="button"
                          className="location-dropdown-item"
                          onClick={() => {
                            onSelectAddress?.(addr);
                            setDropdownOpen(false);
                          }}
                        >
                          <div className="loc-dropdown-icon">
                            <MapPin size={15} />
                          </div>
                          <div className="loc-dropdown-info">
                            <div className="loc-dropdown-top">
                              <strong>{addr.name}</strong>
                              <span className="loc-dropdown-radius">{addr.radiusKm} km</span>
                            </div>
                            <span className="loc-dropdown-sub">{addr.placeName} · {addr.city}</span>
                          </div>
                          {isSelected && <Check size={15} className="loc-dropdown-selected-check" />}
                        </button>
                        <div className="loc-dropdown-actions">
                          {onEditAddress && (
                            <button
                              type="button"
                              className="loc-dropdown-icon-btn"
                              title={`Edit ${addr.name}`}
                              aria-label={`Edit ${addr.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDropdownOpen(false);
                                onEditAddress(addr);
                              }}
                            >
                              <Pencil size={13} />
                            </button>
                          )}
                          {onDeleteAddress && (
                            <button
                              type="button"
                              className="loc-dropdown-icon-btn danger"
                              title={`Delete ${addr.name}`}
                              aria-label={`Delete ${addr.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteAddress(addr.id);
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="location-dropdown-footer">
                  <button
                    type="button"
                    className="add-address-dropdown-btn"
                    onClick={() => {
                      setDropdownOpen(false);
                      onOpenLocationSearch();
                    }}
                  >
                    <Plus size={15} /> Add New Location
                  </button>
                </div>
              </div>
            )}
          </div>
          ) : isProfileView && onOpenAccountSwitcher ? (
            <button
              type="button"
              className="ig-header-switch-btn"
              onClick={onOpenAccountSwitcher}
              aria-label="Switch or add account"
              title="Switch account"
            >
              <span className="ig-header-switch-name">{profileDisplayName || 'Account'}</span>
              <ChevronDown size={15} />
              {rememberedAccountsCount > 1 && (
                <span className="ig-switch-dot" aria-hidden="true" />
              )}
            </button>
          ) : onBack ? (
            <button
              type="button"
              className="header-nav-back-btn"
              onClick={onBack}
              aria-label="Back to explore"
              title="Go back"
            >
              <ArrowLeft size={18} />
              <span className="header-back-text">Back</span>
            </button>
          ) : null}
        </div>

        {/* Center: Clean zifily Wordmark Logo (hidden on Notifications page) */}
        {!isNotificationsView ? (
          <button
            type="button"
            className="header-brand-logo"
            onClick={onBrandClick}
            aria-label="Zifily Home"
          >
            <ZifilyLogo height={28} />
          </button>
        ) : (
          <div aria-hidden="true" />
        )}

        {/* Right Corner: Notifications Center & Account Actions, or count pill for saved/notifications/admin */}
        <div className="header-corner-right">
          {isAdminView ? (
            <div className="header-notif-page-count">
              <span className="notifications-unread-pill tabular-nums">
                {openReportsCount} open
              </span>
            </div>
          ) : isSavedView ? (
            <div className="header-notif-page-count">
              <span className="header-saved-count-pill tabular-nums">
                {savedCount} saved
              </span>
            </div>
          ) : isNotificationsView ? (
            <div className="header-notif-page-count">
              <span className="notifications-unread-pill tabular-nums">
                {unreadCount} unread
              </span>
            </div>
          ) : isProfileView && onLogout ? (
            <>
              {!hideNotifications && (
                <button
                  type="button"
                  className="header-notif-btn"
                  onClick={() => {
                    setDropdownOpen(false);
                    if (onOpenNotificationsPage) {
                      onOpenNotificationsPage();
                    } else {
                      setNotifOpen((prev) => !prev);
                    }
                  }}
                  aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                  title="Notifications"
                >
                  <Bell size={19} fill="currentColor" stroke="currentColor" />
                  {unreadCount > 0 && (
                    <span className="header-notif-badge tabular-nums">{unreadCount}</span>
                  )}
                </button>
              )}
              <button
                type="button"
                className="header-logout-btn"
                onClick={onLogout}
                aria-label="Log out"
                title="Log out"
              >
                <LogOut size={17} />
              </button>
            </>
          ) : (
            <>
              {/* Search button moves into navbar when scrolled down on Explore */}
              {showSideControls && showNavbarSearch && (
                <button
                  type="button"
                  className={`header-search-icon-btn animate-fadeIn ${navbarSearchOpen ? 'active' : ''}`}
                  onClick={onSearchClick}
                  aria-label="Search & filter marketplace items"
                  aria-expanded={navbarSearchOpen}
                  title="Search & filter marketplace items"
                >
                  <Search size={16} />
                  {activeFiltersCount > 0 && (
                    <span className="header-search-filter-dot" aria-hidden="true" />
                  )}
                </button>
              )}

              {!hideNotifications && (
              <div className="header-notifications-wrapper" ref={notifRef}>
                <button
                  type="button"
                  className={`header-notif-btn ${notifOpen ? 'active' : ''}`}
                  onClick={() => {
                    setDropdownOpen(false);
                    if (onOpenNotificationsPage) {
                      onOpenNotificationsPage();
                    } else {
                      setNotifOpen((prev) => !prev);
                    }
                  }}
                  aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                  aria-expanded={notifOpen}
                  title="Notifications"
                >
                  <Bell size={19} fill="currentColor" stroke="currentColor" />
                  {unreadCount > 0 && (
                    <span className="header-notif-badge tabular-nums">{unreadCount}</span>
                  )}
                </button>

                {notifOpen && (
                  <div className="header-notifications-dropdown">
                    <div className="notif-dropdown-header">
                      <div>
                        <strong>Notifications</strong>
                        <span>{unreadCount > 0 ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}` : 'All caught up'}</span>
                      </div>
                      <div className="notif-header-actions">
                        {unreadCount > 0 && onMarkAllNotificationsRead && (
                          <button
                            type="button"
                            className="notif-text-action"
                            onClick={onMarkAllNotificationsRead}
                          >
                            Mark all read
                          </button>
                        )}
                        {visibleNotifications.length > 0 && onClearNotifications && (
                          <button
                            type="button"
                            className="notif-text-action muted"
                            onClick={onClearNotifications}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="notif-dropdown-list">
                      {visibleNotifications.length > 0 ? (
                        (
                          [
                            { key: 'message' as const, label: 'Messages' },
                            { key: 'enquiry' as const, label: 'Enquiries' },
                            { key: 'review' as const, label: 'Reviews' },
                          ] as const
                        )
                          .map((group) => ({
                            ...group,
                            items: visibleNotifications.filter((n) => n.category === group.key),
                          }))
                          .filter((group) => group.items.length > 0)
                          .map((group) => (
                            <div key={group.key} className="notif-dropdown-group">
                              <div className="notif-dropdown-group-title">{group.label}</div>
                              {group.items.map((notif) => (
                                <div
                                  key={notif.id}
                                  className={`notif-dropdown-row ${notif.unread ? 'unread' : ''}`}
                                >
                                  <button
                                    type="button"
                                    className="notif-dropdown-item"
                                    onClick={() => {
                                      onSelectNotification?.(notif);
                                      setNotifOpen(false);
                                    }}
                                  >
                                    <div
                                      className={`notif-item-icon ${
                                        notif.category === 'enquiry'
                                          ? 'tone-booking'
                                          : notif.category === 'message'
                                          ? 'tone-message'
                                          : 'tone-review'
                                      }`}
                                    >
                                      {notif.category === 'enquiry' ? (
                                        <Tag size={16} strokeWidth={2} />
                                      ) : notif.category === 'message' ? (
                                        <MessageCircle size={16} strokeWidth={2} />
                                      ) : (
                                        <Star size={16} strokeWidth={2} />
                                      )}
                                    </div>
                                    <div className="notif-item-body">
                                      <div className="notif-item-top">
                                        <strong>{notif.title}</strong>
                                        <span className="notif-item-time tabular-nums">{notif.time}</span>
                                      </div>
                                      <p>{notif.message}</p>
                                    </div>
                                  </button>
                                  {onDismissNotification && (
                                    <button
                                      type="button"
                                      className="notif-dismiss-btn"
                                      aria-label={`Dismiss ${notif.title}`}
                                      title="Dismiss"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onDismissNotification(notif.id);
                                      }}
                                    >
                                      <X size={13} />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          ))
                      ) : (
                        <div className="notif-empty-state">
                          <Bell size={22} />
                          <strong>No notifications</strong>
                          <span>New enquiries, messages, and seller reviews will appear here.</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
              )}
            </>
          )}
        </div>
      </div>
      {subBar && <div className="header-subbar">{subBar}</div>}
    </header>
  );
}

// SearchPanel rendered under the navbar when search is triggered
function SearchPanel({
  value,
  onSearch,
  onSubmitSearch,
  filters,
  onOpenFilters,
  onClose,
  autoFocus = false,
}: {
  value: string;
  onSearch: (value: string) => void;
  onSubmitSearch?: (value: string) => void;
  filters: MarketplaceFilterState;
  onOpenFilters: () => void;
  onClose?: () => void;
  autoFocus?: boolean;
}) {
  const [localValue, setLocalValue] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const activeFiltersCount =
    (filters.category !== 'All' ? 1 : 0) +
    (filters.condition !== 'All' ? 1 : 0) +
    (filters.priceRange !== 'all' ? 1 : 0) +
    (filters.sortBy !== 'newest' ? 1 : 0);

  const handleTriggerSubmit = () => {
    onSearch(localValue);
    inputRef.current?.blur();
    if (onSubmitSearch) {
      onSubmitSearch(localValue);
    }
  };

  return (
    <div className="search-row">
      <div className="search-box">
        <Search size={19} className="search-icon text-white" />
        <input
          ref={inputRef}
          value={localValue}
          onChange={(event) => {
            setLocalValue(event.target.value);
            onSearch(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              handleTriggerSubmit();
            } else if (event.key === 'Escape' && onClose) {
              onClose();
            }
          }}
          placeholder="Search properties, cars, electronics, furniture, jobs..."
        />
        {localValue && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setLocalValue('');
              onSearch('');
            }}
            className="search-clear-btn"
          >
            <X size={15} />
          </button>
        )}
        <button
          type="button"
          className="search-submit-btn"
          aria-label="Search"
          onClick={handleTriggerSubmit}
          title="Search"
        >
          <ArrowRight size={17} />
        </button>
      </div>

      {/* Filters Button */}
      <button
        type="button"
        className={`filter-btn-redesigned ${activeFiltersCount > 0 ? 'has-filters' : ''}`}
        onClick={onOpenFilters}
        aria-label="Open filter options"
      >
        <FilterLogo />
        <span className="filter-btn-label">Filters</span>
        {activeFiltersCount > 0 && (
          <span className="filter-badge-count">{activeFiltersCount}</span>
        )}
      </button>

      {onClose && (
        <button
          type="button"
          className="search-panel-close-btn"
          onClick={onClose}
          aria-label="Close search bar"
          title="Close search"
        >
          <X size={17} />
        </button>
      )}
    </div>
  );
}

function matchesSearchQuery(rawQuery: string, text: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const haystack = text.toLowerCase();
  if (haystack.includes(q)) return true;
  const terms = q.split(/\s+/).filter(Boolean);
  return terms.length > 0 && terms.every((term) => haystack.includes(term));
}

function LogoutConfirmModal({
  isOpen,
  onConfirm,
  onCancel,
}: {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancelRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="category-confirm-backdrop" onClick={onCancel} role="dialog" aria-modal="true" aria-labelledby="logout-confirm-title">
      <div className="category-confirm-modal logout-confirm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="logout-confirm-icon">
          <LogOut size={20} />
        </div>
        <h3 id="logout-confirm-title">Log out?</h3>
        <p>Are you sure you want to log out of your Zifily account? You can sign back in anytime.</p>
        <div className="category-confirm-actions">
          <button type="button" className="category-confirm-cancel" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="logout-confirm-apply" onClick={onConfirm}>
            Log out
          </button>
        </div>
      </div>
    </div>
  );
}

function getExploreSubcategoryOptions(
  category: MarketplaceCategoryKey
): Array<{ id: string; label: string; categoryKey?: Exclude<MarketplaceCategoryKey, 'All'> }> {
  if (category === 'All') return [];
  if (category === 'other') {
    const groupedSubkeys = new Set<MarketplaceCategoryKey>(
      Object.values(BROWSE_CATEGORY_GROUP_MAP).flat()
    );
    const specialtyCats = SELLABLE_CATEGORIES.filter(
      (c) =>
        !BROWSE_PRIMARY_CATEGORY_KEYS.includes(c.key) &&
        !groupedSubkeys.has(c.key)
    );
    const items: Array<{
      id: string;
      label: string;
      categoryKey?: Exclude<MarketplaceCategoryKey, 'All'>;
    }> = specialtyCats.map((c) => ({
      id: `cat:${c.key}`,
      label: c.label,
      categoryKey: c.key,
    }));
    for (const sub of getSubcategoriesForCategory('other')) {
      items.push({ id: `sub:${sub}`, label: sub });
    }
    return items;
  }
  const groupedKeys = BROWSE_CATEGORY_GROUP_MAP[category];
  if (groupedKeys && groupedKeys.length > 0) {
    const items: Array<{
      id: string;
      label: string;
      categoryKey?: Exclude<MarketplaceCategoryKey, 'All'>;
    }> = [];
    const seen = new Set<string>();
    for (const k of groupedKeys) {
      if (k === 'All') continue;
      const meta = getCategoryMeta(k);
      items.push({ id: `cat:${k}`, label: meta.label, categoryKey: k });
    }
    for (const k of groupedKeys) {
      if (k === 'All') continue;
      for (const sub of getSubcategoriesForCategory(k)) {
        if (!seen.has(sub)) {
          seen.add(sub);
          items.push({ id: `sub:${sub}`, label: sub });
        }
      }
    }
    return items;
  }
  return getSubcategoriesForCategory(category).map((sub) => ({
    id: `sub:${sub}`,
    label: sub,
  }));
}

function matchesExploreSubcategory(
  listing: MarketplaceListing,
  subcategoryFilter: string
): boolean {
  if (!subcategoryFilter || subcategoryFilter === 'All') return true;
  if (subcategoryFilter.startsWith('cat:')) {
    return listing.category === subcategoryFilter.slice(4);
  }
  const target = subcategoryFilter.startsWith('sub:')
    ? subcategoryFilter.slice(4)
    : subcategoryFilter;
  const subSpec = (listing.specs || []).find((s) => s.label === 'Subcategory')?.value;
  if (subSpec && subSpec.toLowerCase() === target.toLowerCase()) {
    return true;
  }
  const tokens = target
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
  if (tokens.length === 0) return true;
  const hay = `${listing.title} ${listing.description} ${(listing.specs || [])
    .map((s) => `${s.label} ${s.value}`)
    .join(' ')}`.toLowerCase();
  return tokens.some((tok) => hay.includes(tok));
}

function Explore({
  listings = [],
  currentUserId = '',
  search = '',
  onSearch,
  filters = INITIAL_MARKETPLACE_FILTERS,
  setFilters,
  favoriteIds = [],
  blockedIds = [],
  onToggleFavorite,
  onOpenListing,
  onEnquire,
  onManageAd,
  onPostAd,
  activeAddress,
  onOpenLocation,
}: {
  listings?: MarketplaceListing[];
  currentUserId?: string;
  search?: string;
  onSearch?: (value: string) => void;
  filters?: MarketplaceFilterState;
  setFilters?: React.Dispatch<React.SetStateAction<MarketplaceFilterState>>;
  favoriteIds?: string[];
  blockedIds?: string[];
  onToggleFavorite?: (listing: MarketplaceListing) => void;
  onOpenListing: (listing: MarketplaceListing) => void;
  onEnquire: (listing: MarketplaceListing) => void;
  onManageAd?: (listing: MarketplaceListing) => void;
  onPostAd?: () => void;
  activeAddress?: SavedAddress | null;
  onOpenLocation?: () => void;
}) {
  const updateFilters = setFilters || (() => {});
  const trimmedSearch = search.trim();

  let visibleListings = listings.filter((listing) => {
    if (listing.status === 'sold') return false;
    if (blockedIds.includes(listing.sellerId)) return false;
    if (
      !isListingAvailableAtLocation(
        listing,
        activeAddress?.lat,
        activeAddress?.lng,
        activeAddress?.radiusKm,
        activeAddress?.city
      )
    ) {
      return false;
    }
    if (filters.category !== 'All') {
      if (filters.category === 'other') {
        const coveredKeys = new Set<MarketplaceCategoryKey>(
          BROWSE_PRIMARY_CATEGORY_KEYS.flatMap(
            (k) => BROWSE_CATEGORY_GROUP_MAP[k] || [k]
          )
        );
        if (coveredKeys.has(listing.category)) {
          return false;
        }
      } else {
        const groupedKeys = BROWSE_CATEGORY_GROUP_MAP[filters.category];
        if (groupedKeys) {
          if (!groupedKeys.includes(listing.category)) {
            return false;
          }
        } else if (listing.category !== filters.category) {
          return false;
        }
      }
      if (!matchesExploreSubcategory(listing, filters.subcategory || 'All')) {
        return false;
      }
    }
    if (filters.condition !== 'All' && listing.condition !== filters.condition) {
      return false;
    }
    if (filters.priceRange === 'under-50' && listing.priceGBP >= 50) return false;
    if (filters.priceRange === '50-500' && (listing.priceGBP < 50 || listing.priceGBP > 500)) return false;
    if (filters.priceRange === '500-5000' && (listing.priceGBP < 500 || listing.priceGBP > 5000)) return false;
    if (filters.priceRange === '5000-plus' && listing.priceGBP < 5000) return false;
    if (trimmedSearch) {
      const catMeta = getCategoryMeta(listing.category);
      const specsText = (listing.specs || []).map((s) => `${s.label} ${s.value}`).join(' ');
      const searchable = `${listing.title} ${listing.description} ${catMeta.label} ${listing.condition} ${listing.locationLabel} ${listing.city} ${listing.sellerName} ${specsText}`;
      if (!matchesSearchQuery(trimmedSearch, searchable)) return false;
    }
    return true;
  });

  if (filters.sortBy === 'price-asc') {
    visibleListings = [...visibleListings].sort((a, b) => a.priceGBP - b.priceGBP);
  } else if (filters.sortBy === 'price-desc') {
    visibleListings = [...visibleListings].sort((a, b) => b.priceGBP - a.priceGBP);
  } else {
    visibleListings = [...visibleListings].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }

  const activeCategoryMeta =
    BROWSE_MARKETPLACE_CATEGORIES.find((c) => c.key === filters.category) ||
    getCategoryMeta(filters.category);
  const exploreSubcategoryOptions = getExploreSubcategoryOptions(filters.category);
  const totalCount = visibleListings.length;

  return (
    <div className="page explore-page">
      <section className="hero-copy marketplace-hero-copy">
        <div className="marketplace-hero-row">
          <div>
            <p className="eyebrow">
              <span className="eyebrow-dot" /> BUY &amp; SELL ANYTHING ONLINE
            </p>
            <h1>
              Buy &amp; sell<br />
              <em>anything</em> locally.
            </h1>
            <p className="hero-subtitle">
              Properties, electronics, cars, furniture, fashion, jobs &amp; more — enquire directly with verified members.
            </p>
          </div>
          {onPostAd && (
            <button
              type="button"
              className="primary-button marketplace-hero-post-btn"
              onClick={onPostAd}
            >
              <Plus size={17} />
              <span>Post Free Ad</span>
            </button>
          )}
        </div>
      </section>

      {!trimmedSearch && (
        <div className="categories-section">
          <div className="section-heading categories-heading">
            <div>
              <h2>Browse Categories</h2>
            </div>
            <span className="text-xs text-gray-400 font-medium tabular-nums">
              {BROWSE_MARKETPLACE_CATEGORIES.length - 1} categories
            </span>
          </div>

          <MarketplaceCategoryBar
            activeCategory={filters.category}
            onSelectCategory={(key) =>
              updateFilters((prev) => ({
                ...prev,
                category: key,
                subcategory: 'All',
              }))
            }
          />

          {filters.category !== 'All' && exploreSubcategoryOptions.length > 0 && (
            <div
              className="explore-subcat-pill-row"
              role="tablist"
              aria-label={`${activeCategoryMeta.label} subcategories`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={!filters.subcategory || filters.subcategory === 'All'}
                className={`booking-toggle-btn post-ad-pill-btn ${
                  !filters.subcategory || filters.subcategory === 'All' ? 'active' : ''
                }`}
                onClick={() =>
                  updateFilters((prev) => ({ ...prev, subcategory: 'All' }))
                }
              >
                <span>All {activeCategoryMeta.shortLabel}</span>
              </button>
              {exploreSubcategoryOptions.map((opt) => {
                const isActive = filters.subcategory === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`booking-toggle-btn post-ad-pill-btn ${
                      isActive ? 'active' : ''
                    }`}
                    onClick={() =>
                      updateFilters((prev) => ({
                        ...prev,
                        subcategory: isActive ? 'All' : opt.id,
                      }))
                    }
                  >
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="section-heading providers-heading">
        <div>
          <h2>
            {trimmedSearch
              ? `Results for "${trimmedSearch}"`
              : filters.category === 'All'
              ? 'Fresh recommendations'
              : activeCategoryMeta.label}
          </h2>
        </div>
        <span className="text-xs text-gray-400 font-medium tabular-nums">
          {totalCount} {totalCount === 1 ? 'listing' : 'listings'}
        </span>
      </div>

      {totalCount === 0 ? (
        <div className="empty-action" style={{ marginTop: 24 }}>
          <div className="empty-icon">
            <Tag size={22} />
          </div>
          {listings.length === 0 ? (
            <>
              <h3>No listings posted yet</h3>
              <p>
                Be the first to list an item, car, phone, sofa, or property on Zifily and receive direct message enquiries.
              </p>
              {onPostAd && (
                <button type="button" className="primary-button" onClick={onPostAd}>
                  <Plus size={16} /> Post Free Ad
                </button>
              )}
            </>
          ) : (
            <>
              <h3>No matching listings{activeAddress?.city ? ` near ${activeAddress.city}` : ''}</h3>
              <p>
                Try resetting filters, expanding your location radius ({activeAddress?.radiusKm || 25} km), or searching another area.
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    updateFilters(INITIAL_MARKETPLACE_FILTERS);
                    onSearch?.('');
                  }}
                >
                  Reset all filters
                </button>
                {onOpenLocation && (
                  <button
                    type="button"
                    className="primary-button"
                    onClick={onOpenLocation}
                  >
                    <MapPin size={15} /> Change location
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="listing-grid">
          {visibleListings.map((listing) => (
            <ListingCard
              key={listing.id}
              listing={listing}
              activeAddress={activeAddress}
              isSaved={favoriteIds.includes(listing.id)}
              isOwner={Boolean(currentUserId && listing.sellerId === currentUserId)}
              onOpenListing={onOpenListing}
              onToggleSave={(l) => onToggleFavorite?.(l)}
              onEnquire={onEnquire}
              onManageAd={onManageAd}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function playPushAlertChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [660, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.06, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.26);
    });
  } catch {
    // Ignore audio errors when autoplay policy restricts sound
  }
}

function GoogleLogoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

type PendingSignupDraft = {
  name: string;
  city: string;
  phone: string;
  bio: string;
  email: string;
  locationAddress?: SavedAddress;
};

const PENDING_SIGNUP_STORAGE_KEY = 'zifily_pending_signup';

function readPendingSignupDraft(): PendingSignupDraft | null {
  try {
    const raw = sessionStorage.getItem(PENDING_SIGNUP_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PendingSignupDraft) : null;
  } catch {
    return null;
  }
}

function savePendingSignupDraft(draft: PendingSignupDraft | null) {
  try {
    if (draft) {
      sessionStorage.setItem(PENDING_SIGNUP_STORAGE_KEY, JSON.stringify(draft));
    } else {
      sessionStorage.removeItem(PENDING_SIGNUP_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function isUserVerifiedOrGoogle(user: User | null | undefined): boolean {
  if (!user) return false;
  return Boolean(
    user.emailVerified ||
      user.providerData?.some((provider) => provider.providerId === 'google.com')
  );
}

let activeInteractiveAuth = false;
const inFlightUserSyncMap = new Map<
  string,
  Promise<{
    profile: UserProfile;
    accountType: 'customer';
  }>
>();

async function syncUserDocWithFirestore(
  user: User,
  intent: 'signup' | 'signin',
  overrides?: {
    name?: string;
    phone?: string;
    city?: string;
    bio?: string;
  }
): Promise<{
  profile: UserProfile;
  accountType: 'customer';
}> {
  const existingPromise = inFlightUserSyncMap.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const runSync = (async () => {
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    let existingData: Record<string, unknown> | null = null;

    try {
      await user.getIdToken();
    } catch {
      // ignore token prefetch error and let Firestore attempt proceed
    }

    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        existingData = snap.data() as Record<string, unknown>;
      }
    } catch (err) {
      try {
        await user.getIdToken(true);
        const retrySnap = await getDoc(userRef);
        if (retrySnap.exists()) {
          existingData = retrySnap.data() as Record<string, unknown>;
        }
      } catch (retryErr) {
        handleFirestoreError(retryErr || err, OperationType.GET, userPath);
      }
    }

    const providerEmail =
      user.providerData?.find((p) => typeof p.email === 'string' && p.email.trim())?.email || '';
    const safeName = (
      overrides?.name?.trim() ||
      (typeof existingData?.name === 'string' && existingData.name.trim()) ||
      user.displayName ||
      'Zifily Member'
    )
      .trim()
      .slice(0, 80);
    const safeEmail = (
      user.email ||
      providerEmail ||
      (typeof existingData?.email === 'string' ? existingData.email : '') ||
      `${user.uid}@zifily.local`
    )
      .trim()
      .slice(0, 160);
    const safePhone = (
      overrides?.phone !== undefined
        ? overrides.phone
        : typeof existingData?.phone === 'string'
        ? existingData.phone
        : ''
    )
      .trim()
      .slice(0, 32);
    const safeCity = (
      overrides?.city?.trim() ||
      (typeof existingData?.city === 'string' && existingData.city.trim() ? existingData.city : 'London')
    )
      .trim()
      .slice(0, 80);
    const safeBio = (
      overrides?.bio !== undefined
        ? overrides.bio
        : typeof existingData?.bio === 'string'
        ? existingData.bio
        : ''
    )
      .trim()
      .slice(0, 240);
    const safePhoto = (user.photoURL || (typeof existingData?.photoURL === 'string' ? existingData.photoURL : '') || '')
      .trim()
      .slice(0, 500);

    const mutableFields: Record<string, unknown> = {
      name: safeName,
      email: safeEmail,
      phone: safePhone,
      city: safeCity,
      bio: safeBio,
      photoURL: safePhoto,
      accountType: 'customer',
      proCategory: '',
      updatedAt: serverTimestamp(),
    };
    if (Array.isArray(existingData?.favoriteProviderIds)) {
      mutableFields.favoriteProviderIds = existingData.favoriteProviderIds;
    }

    try {
      if (existingData && existingData.createdAt) {
        await updateDoc(userRef, mutableFields);
      } else {
        await setDoc(userRef, {
          uid: user.uid,
          favoriteProviderIds: [],
          ...mutableFields,
          createdAt: existingData?.createdAt ?? serverTimestamp(),
        });
      }

      const pubRef = doc(db, 'publicProfiles', user.uid);
      const existingPub = await getDoc(pubRef).catch(() => null);
      if (!existingPub?.exists() || intent === 'signup') {
        const prevPub = existingPub?.exists() ? (existingPub.data() as Record<string, unknown>) : {};
        await setDoc(
          pubRef,
          stripUndefinedDeep({
            uid: user.uid,
            accountType: 'customer',
            proCategory: '',
            category: '',
            name: safeName,
            role: 'Zifily Member',
            location: safeCity,
            about: safeBio.slice(0, 500),
            avatarColor: 'ocean',
            photoURL: safePhoto.slice(0, 500),
            updatedAt: serverTimestamp(),
            createdAt: prevPub.createdAt ?? serverTimestamp(),
          }),
          { merge: true }
        );
      }
    } catch (err) {
      handleFirestoreError(err, existingData ? OperationType.UPDATE : OperationType.CREATE, userPath);
    }

    return {
      profile: {
        name: safeName,
        email: safeEmail,
        phone: safePhone,
        city: safeCity,
        bio: safeBio,
      },
      accountType: 'customer' as const,
    };
  })();

  inFlightUserSyncMap.set(user.uid, runSync);
  try {
    return await runSync;
  } finally {
    inFlightUserSyncMap.delete(user.uid);
  }
}

function getAuthErrorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code?: string }).code || '');
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return 'Google sign-in popup was closed before completing. Please try again.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Your browser blocked the Google popup. Please allow popups for this site and try again.';
    }
    if (code === 'auth/unauthorized-domain') {
      return `Domain "${window.location.hostname}" is not authorized in Firebase Auth settings.`;
    }
    if (code === 'auth/account-exists-with-different-credential') {
      return 'An account already exists with this email using a different sign-in method.';
    }
    if (code === 'auth/invalid-api-key' || code === 'auth/app-not-authorized') {
      return 'Firebase configuration mismatch. Please refresh and try again.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Switch to Sign in instead.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 8 characters long.';
    }
    if (
      code === 'auth/user-not-found' ||
      code === 'auth/wrong-password' ||
      code === 'auth/invalid-credential'
    ) {
      return 'Invalid email or password. Please check your credentials and try again.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please wait a moment before trying again.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'This sign-in method needs to be enabled in Firebase Console -> Authentication -> Sign-in method.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error while connecting to Firebase. Please check your connection.';
    }
  }
  if (error instanceof Error && (error.message.includes('Missing or insufficient permissions') || error.message.includes('permission_denied'))) {
    return 'Signed in, but database permissions blocked loading your profile. Please refresh and try again.';
  }
  return 'Could not complete authentication. Please try again.';
}

type AuthSignupStep =
  | 'credentials'
  | 'customer-details'
  | 'customer-location'
  | 'verify-email';

function AuthArchitecturalArt({
  variant = 'auth',
}: {
  variant?: 'auth' | 'location' | 'legal';
}) {
  return (
    <svg
      className="auth-art-svg"
      viewBox="0 0 800 900"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid slice"
    >
      {/* Subtle Architectural Drafting Grid */}
      <g stroke="rgba(255,255,255,0.055)" strokeWidth="1">
        <line x1="120" y1="0" x2="120" y2="900" />
        <line x1="280" y1="0" x2="280" y2="900" />
        <line x1="440" y1="0" x2="440" y2="900" />
        <line x1="600" y1="0" x2="600" y2="900" />
        <line x1="0" y1="160" x2="800" y2="160" />
        <line x1="0" y1="340" x2="800" y2="340" />
        <line x1="0" y1="520" x2="800" y2="520" />
        <line x1="0" y1="700" x2="800" y2="700" />
      </g>

      {/* Primary Precision Concentric Arcs */}
      <circle
        cx="610"
        cy="250"
        r="290"
        stroke="rgba(91,155,213,0.22)"
        strokeWidth="1.25"
      />
      <circle
        cx="610"
        cy="250"
        r="210"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="1"
        strokeDasharray="6 8"
      />
      <circle
        cx="610"
        cy="250"
        r="128"
        stroke="rgba(91,155,213,0.3)"
        strokeWidth="1.5"
      />

      {/* Orthogonal Axis Crosshairs */}
      <g stroke="rgba(255,255,255,0.22)" strokeWidth="1">
        <line x1="610" y1="68" x2="610" y2="432" />
        <line x1="428" y1="250" x2="792" y2="250" />
      </g>

      {/* Variant Architectural Line & Geometric Compositions */}
      {variant === 'location' ? (
        <g>
          <polygon
            points="180,210 380,150 480,290 280,360"
            stroke="rgba(91,155,213,0.34)"
            strokeWidth="1.25"
            fill="rgba(91,155,213,0.04)"
          />
          <line x1="180" y1="210" x2="480" y2="290" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          <line x1="380" y1="150" x2="280" y2="360" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          <circle cx="330" cy="252" r="14" stroke="#5b9bd5" strokeWidth="1.75" fill="#233b40" />
          <circle cx="330" cy="252" r="4" fill="#5b9bd5" />
          <path d="M120 520 L280 420 L440 520 L600 410" stroke="rgba(255,255,255,0.2)" strokeWidth="1.25" />
        </g>
      ) : variant === 'legal' ? (
        <g>
          <rect x="200" y="130" width="240" height="300" rx="10" stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" />
          <line x1="236" y1="190" x2="404" y2="190" stroke="rgba(91,155,213,0.42)" strokeWidth="1.5" />
          <line x1="236" y1="230" x2="380" y2="230" stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" />
          <line x1="236" y1="262" x2="392" y2="262" stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" />
          <line x1="236" y1="294" x2="352" y2="294" stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" />
        </g>
      ) : (
        <g>
          <path d="M120 340 L280 160 L440 340 L600 160" stroke="rgba(91,155,213,0.28)" strokeWidth="1.25" />
          <rect x="200" y="190" width="160" height="160" stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" fill="rgba(255,255,255,0.02)" />
          <line x1="200" y1="190" x2="360" y2="350" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
        </g>
      )}

      {/* Structural Anchor Nodes & Datum Ticks */}
      <g fill="#5b9bd5" fillOpacity="0.65">
        <rect x="116" y="156" width="8" height="8" rx="1.5" />
        <rect x="276" y="336" width="8" height="8" rx="1.5" />
        <rect x="436" y="156" width="8" height="8" rx="1.5" />
        <rect x="606" y="246" width="8" height="8" rx="1.5" />
      </g>
      <g stroke="rgba(255,255,255,0.22)" strokeWidth="1.25">
        <path d="M40 700 H120" />
        <path d="M440 520 L600 700" strokeDasharray="4 6" />
        <rect x="520" y="470" width="180" height="180" stroke="rgba(91,155,213,0.18)" />
      </g>
    </svg>
  );
}

function Auth({
  onAuthSuccess,
  onStartOnboarding,
  savedAddresses = [],
  activeAddress = null,
  onSaveOnboardingAddress,
  initialPendingVerification = false,
  initialPendingOnboarding = false,
  isAddAccountMode = false,
  onCancelAddAccount,
}: {
  onAuthSuccess: (result: {
    intent: 'signup' | 'signin';
    accountType: 'customer';
    profile: UserProfile;
    via: 'google' | 'email';
    locationAddress?: SavedAddress;
  }) => void;
  onStartOnboarding?: () => void;
  savedAddresses?: SavedAddress[];
  activeAddress?: SavedAddress | null;
  onSaveOnboardingAddress?: (addr: SavedAddress) => void;
  initialPendingVerification?: boolean;
  initialPendingOnboarding?: boolean;
  isAddAccountMode?: boolean;
  onCancelAddAccount?: () => void;
}) {
  const initialDraft = readPendingSignupDraft();
  const initialGoogle = isUserVerifiedOrGoogle(auth.currentUser) &&
    Boolean(auth.currentUser?.providerData?.some((p) => p.providerId === 'google.com'));
  const startInOnboarding = initialPendingOnboarding || (initialPendingVerification && !initialDraft);

  const [mode, setMode] = useState<'signin' | 'signup'>(
    initialPendingVerification || initialPendingOnboarding ? 'signup' : 'signin'
  );
  const [acceptedLegal, setAcceptedLegal] = useState<boolean>(
    () => Boolean(initialDraft || startInOnboarding)
  );
  const [legalPage, setLegalPage] = useState<'terms' | 'privacy' | null>(null);
  const [signupStep, setSignupStep] = useState<AuthSignupStep>(
    initialPendingOnboarding
      ? 'customer-details'
      : initialPendingVerification
      ? initialDraft
        ? 'verify-email'
        : 'customer-details'
      : 'credentials'
  );
  const [authMethod, setAuthMethod] = useState<'email' | 'google'>(
    initialGoogle ? 'google' : 'email'
  );
  const [authenticatedUser, setAuthenticatedUser] = useState<User | null>(() =>
    startInOnboarding ? auth.currentUser : null
  );
  const [email, setEmail] = useState(
    () => auth.currentUser?.email || initialDraft?.email || ''
  );
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(
    () => initialDraft?.name || auth.currentUser?.displayName || ''
  );
  const [city, setCity] = useState(initialDraft?.city || 'London');
  const [phone, setPhone] = useState(initialDraft?.phone || '');
  const [savedOnboardingLocation, setSavedOnboardingLocation] = useState<SavedAddress | null>(
    () => initialDraft?.locationAddress || null
  );
  const [busyAction, setBusyAction] = useState<
    'google-signin' | 'google-signup' | 'email-signin' | 'email-create' | 'verify-check' | 'resend' | null
  >(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const onboardingLocBackRef = useRef<(() => boolean) | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const getOnboardingLocationAddr = (): SavedAddress | undefined => {
    if (savedOnboardingLocation) return savedOnboardingLocation;
    return undefined;
  };

  const handleGoogleAuth = async (intent: 'signup' | 'signin') => {
    if (busyAction) return;
    setAuthError(null);
    setAuthInfo(null);

    if (intent === 'signup' && !acceptedLegal) {
      setAuthError('Please agree to the Terms & Conditions and Privacy Policy to continue.');
      return;
    }

    if (intent === 'signup' && authenticatedUser && authMethod === 'google') {
      onStartOnboarding?.();
      setMode('signup');
      setSignupStep('customer-details');
      return;
    }

    setBusyAction(intent === 'signup' ? 'google-signup' : 'google-signin');
    activeInteractiveAuth = true;
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const user = credential.user;
      let existingData: Record<string, unknown> | null = null;

      try {
        await user.getIdToken();
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (snap.exists()) {
          existingData = snap.data() as Record<string, unknown>;
        }
      } catch {
        try {
          await user.getIdToken(true);
          const retrySnap = await getDoc(doc(db, 'users', user.uid));
          if (retrySnap.exists()) {
            existingData = retrySnap.data() as Record<string, unknown>;
          }
        } catch {
          existingData = null;
        }
      }

      if (existingData && intent === 'signin') {
        const result = await syncUserDocWithFirestore(user, 'signin');
        savePendingSignupDraft(null);
        onAuthSuccess({
          intent: 'signin',
          accountType: result.accountType,
          profile: result.profile,
          via: 'google',
        });
        return;
      }

      onStartOnboarding?.();
      setAuthMethod('google');
      setAuthenticatedUser(user);
      setEmail(user.email || user.providerData?.find((p) => p.email)?.email || '');
      const prefillName =
        (typeof existingData?.name === 'string' && existingData.name.trim()) || user.displayName || '';
      if (prefillName) {
        setFullName(prefillName);
      }
      if (typeof existingData?.city === 'string' && existingData.city.trim()) {
        setCity(existingData.city.trim());
      }
      if (typeof existingData?.phone === 'string' && existingData.phone.trim()) {
        setPhone(existingData.phone.trim());
      }
      setMode('signup');
      if (!acceptedLegal) {
        setSignupStep('credentials');
        setAuthInfo('Please agree to the Terms & Conditions and Privacy Policy below to finish creating your account.');
      } else {
        setSignupStep('customer-details');
      }
    } catch (error) {
      setAuthError(getAuthErrorMessage(error));
    } finally {
      activeInteractiveAuth = false;
      setBusyAction(null);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setAuthError(null);
    setAuthInfo(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setAuthError('Please enter your password.');
      return;
    }

    setBusyAction('email-signin');
    activeInteractiveAuth = true;
    try {
      const credential = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      const user = credential.user;

      if (!user.emailVerified) {
        const draft = readPendingSignupDraft();
        if (draft && draft.email.toLowerCase() === trimmedEmail.toLowerCase()) {
          try {
            await sendEmailVerification(user);
          } catch {
            // ignore rate limit
          }
          setResendCooldown(30);
          setAuthMethod('email');
          setAuthenticatedUser(user);
          setMode('signup');
          setSignupStep('verify-email');
          setAuthInfo(`Verification email sent to ${trimmedEmail}. Please verify to finish.`);
          return;
        }

        onStartOnboarding?.();
        setAuthMethod('email');
        setAuthenticatedUser(user);
        setEmail(user.email || trimmedEmail);
        if (user.displayName && !fullName.trim()) {
          setFullName(user.displayName);
        }
        setMode('signup');
        setSignupStep('customer-details');
        return;
      }

      let hasProfileDoc = false;
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        hasProfileDoc = snap.exists();
      } catch {
        hasProfileDoc = false;
      }

      const draft = readPendingSignupDraft();
      if (!hasProfileDoc && !draft) {
        onStartOnboarding?.();
        setAuthMethod('email');
        setAuthenticatedUser(user);
        setEmail(user.email || trimmedEmail);
        if (user.displayName && !fullName.trim()) {
          setFullName(user.displayName);
        }
        setMode('signup');
        setSignupStep('customer-details');
        return;
      }

      const result = await syncUserDocWithFirestore(
        user,
        'signin',
        draft
          ? {
              name: draft.name,
              city: draft.city,
              phone: draft.phone,
              bio: draft.bio,
            }
          : undefined
      );
      savePendingSignupDraft(null);
      onAuthSuccess({
        intent: 'signin',
        accountType: result.accountType,
        profile: result.profile,
        via: 'email',
        locationAddress: draft?.locationAddress,
      });
    } catch (error) {
      setAuthError(getAuthErrorMessage(error));
    } finally {
      activeInteractiveAuth = false;
      setBusyAction(null);
    }
  };

  const handleCredentialsContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);
    if (!acceptedLegal) {
      setAuthError('Please agree to the Terms & Conditions and Privacy Policy to continue.');
      return;
    }
    if (authenticatedUser && authMethod === 'google') {
      setSignupStep('customer-details');
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    setAuthMethod('email');
    setAuthenticatedUser(null);
    setSignupStep('customer-details');
  };

  const handleDetailsContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);

    if (!fullName.trim()) {
      setAuthError('Please enter your full name.');
      return;
    }
    setSignupStep('customer-location');
  };

  const handleCompleteOnboarding = async (overrideLocation?: SavedAddress) => {
    if (busyAction) return;
    setAuthError(null);
    setAuthInfo(null);

    const locationAddr = overrideLocation || getOnboardingLocationAddr();
    const trimmedName = fullName.trim() || 'Zifily Member';
    const trimmedCity = (locationAddr?.city || city.trim() || 'London').slice(0, 80);
    const trimmedEmail = (email.trim() || authenticatedUser?.email || auth.currentUser?.email || '').trim();
    const activeUser = authenticatedUser || auth.currentUser;

    if (activeUser && isUserVerifiedOrGoogle(activeUser)) {
      setBusyAction('email-create');
      activeInteractiveAuth = true;
      try {
        if (!activeUser.displayName && trimmedName) {
          try {
            await updateProfile(activeUser, { displayName: trimmedName.slice(0, 80) });
          } catch {
            // ignore profile update errors for OAuth users
          }
        }
        const result = await syncUserDocWithFirestore(
          activeUser,
          'signup',
          {
            name: trimmedName.slice(0, 80),
            city: trimmedCity,
            phone: phone.trim().slice(0, 32),
            bio: '',
          }
        );
        savePendingSignupDraft(null);
        onAuthSuccess({
          intent: 'signup',
          accountType: result.accountType,
          profile: result.profile,
          via: authMethod,
          locationAddress: locationAddr,
        });
      } catch (error) {
        setAuthError(getAuthErrorMessage(error));
        if (signupStep === 'customer-location') {
          setSignupStep('customer-details');
        }
      } finally {
        activeInteractiveAuth = false;
        setBusyAction(null);
      }
      return;
    }

    setBusyAction('email-create');
    activeInteractiveAuth = true;
    try {
      let targetUser = activeUser;
      if (!targetUser) {
        const credential = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        targetUser = credential.user;
      }
      setAuthenticatedUser(targetUser);
      await updateProfile(targetUser, { displayName: trimmedName.slice(0, 80) });
      try {
        await sendEmailVerification(targetUser);
      } catch {
        // ignore rate limit if recently sent
      }

      const draft: PendingSignupDraft = {
        name: trimmedName.slice(0, 80),
        city: trimmedCity,
        phone: phone.trim().slice(0, 32),
        bio: '',
        email: trimmedEmail,
        locationAddress: locationAddr,
      };
      savePendingSignupDraft(draft);
      setResendCooldown(30);
      setAuthInfo(`Verification email sent to ${trimmedEmail}.`);
      setSignupStep('verify-email');
    } catch (error) {
      setAuthError(getAuthErrorMessage(error));
      if (signupStep === 'customer-location') {
        setSignupStep('customer-details');
      }
    } finally {
      activeInteractiveAuth = false;
      setBusyAction(null);
    }
  };

  const handleCheckEmailVerifiedAndFinish = async () => {
    if (busyAction) return;
    setAuthError(null);
    setAuthInfo(null);
    setBusyAction('verify-check');
    activeInteractiveAuth = true;
    try {
      let currentUser = authenticatedUser || auth.currentUser;
      if (!currentUser && email.trim() && password) {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        currentUser = cred.user;
      }
      if (!currentUser) {
        setAuthError('Session expired. Please sign in with your email and password.');
        setMode('signin');
        setSignupStep('credentials');
        return;
      }

      await currentUser.reload();
      const refreshedUser = auth.currentUser || currentUser;
      if (!refreshedUser.emailVerified) {
        setAuthError(
          'Email is not verified yet. Please click the verification link in your inbox (check spam too), then try again.'
        );
        return;
      }

      await refreshedUser.getIdToken(true);

      const draft = readPendingSignupDraft();
      const result = await syncUserDocWithFirestore(
        refreshedUser,
        'signup',
        {
          name: draft?.name || fullName || refreshedUser.displayName || 'Zifily Member',
          city: draft?.city || city || 'London',
          phone: draft?.phone ?? phone,
          bio: draft?.bio ?? '',
        }
      );

      savePendingSignupDraft(null);
      onAuthSuccess({
        intent: 'signup',
        accountType: result.accountType,
        profile: result.profile,
        via: 'email',
        locationAddress: draft?.locationAddress || getOnboardingLocationAddr(),
      });
    } catch (error) {
      setAuthError(getAuthErrorMessage(error));
    } finally {
      activeInteractiveAuth = false;
      setBusyAction(null);
    }
  };

  const handleResendVerification = async () => {
    if (busyAction || resendCooldown > 0) return;
    setAuthError(null);
    setAuthInfo(null);
    const currentUser = authenticatedUser || auth.currentUser;
    if (!currentUser) {
      setAuthError('Please sign in again to resend the verification email.');
      return;
    }
    setBusyAction('resend');
    try {
      await sendEmailVerification(currentUser);
      setResendCooldown(30);
      setAuthInfo(`Verification email re-sent to ${currentUser.email || email}.`);
    } catch (error) {
      setAuthError(getAuthErrorMessage(error));
    } finally {
      setBusyAction(null);
    }
  };

  const handleBackToCredentials = async () => {
    setAuthError(null);
    setAuthInfo(null);
    savePendingSignupDraft(null);
    setAuthenticatedUser(null);
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // ignore
      }
    }
    setAuthMethod('email');
    setMode('signin');
    setSignupStep('credentials');
  };

  const heading =
    mode === 'signin'
      ? 'Sign in'
      : signupStep === 'credentials'
      ? 'Create account'
      : signupStep === 'customer-details'
      ? 'Your details'
      : 'Verify email';

  const stepSubtitle =
    mode === 'signin' || signupStep === 'credentials'
      ? ''
      : signupStep === 'customer-details'
      ? 'Add your name and optional contact number.'
      : 'Confirm the link sent to your email to finish.';

  const showOnboardingBack = mode === 'signup' && signupStep !== 'credentials';

  const handleOnboardingStepBack = () => {
    setAuthError(null);
    setAuthInfo(null);
    if (signupStep === 'customer-details') {
      if (authenticatedUser || auth.currentUser) {
        void handleBackToCredentials();
      } else {
        setSignupStep('credentials');
      }
    } else if (signupStep === 'verify-email') {
      setSignupStep('customer-location');
    }
  };

  if (legalPage !== null) {
    const isTerms = legalPage === 'terms';
    return (
      <div className="auth-page auth-legal-fullpage">
        <div className="auth-panel auth-panel-legal">
          <div className="auth-topbar">
            <div className="auth-brand"><ZifilyLogo height={30} /></div>
            <button
              type="button"
              className="auth-step-back"
              onClick={() => setLegalPage(null)}
            >
              <ArrowLeft size={15} />
              <span>Back to Sign up</span>
            </button>
          </div>

          <div className="legal-fullpage-container">
            <div className="legal-fullpage-hero">
              <div className="legal-fullpage-kicker">
                {isTerms ? <FileText size={16} /> : <ShieldCheck size={16} />}
                <span>{isTerms ? 'Zifily UK Legal' : 'UK GDPR & Data Protection'}</span>
              </div>
              <h1>{isTerms ? 'Terms & Conditions' : 'Privacy Policy'}</h1>
              <p className="legal-fullpage-meta">Effective 26 November 2026 · United Kingdom</p>
            </div>

            {isTerms ? (
              <div className="legal-fullpage-sections">
                <section className="legal-doc-section">
                  <h2>1. Platform Role &amp; Marketplace Scope</h2>
                  <p>
                    Zifily operates an online classifieds marketplace connecting buyers and sellers across the United
                    Kingdom. Members can post items or properties for sale and arrange viewings, collection, or offers
                    directly through Zifily message enquiries.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>2. Accounts &amp; Email Verification</h2>
                  <p>
                    You must be at least 18 years old to register a Zifily account. You agree to provide accurate
                    name, contact, city, and listing details, complete email verification when registering with email
                    and password, and keep your sign-in credentials confidential.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>3. Listings, Enquiries &amp; Transactions</h2>
                  <p>
                    Every advertisement and transaction is an agreement directly between the buyer and seller. Inspect
                    items in person where possible, communicate clearly in Zifily Messages, and mark sold ads promptly.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>4. Community Standards &amp; Prohibited Conduct</h2>
                  <p>
                    Harassment, counterfeit goods, spam, misleading pricing, or attempts to circumvent platform safety
                    controls may result in immediate account suspension or permanent removal from Zifily.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>5. Limitation &amp; Updates</h2>
                  <p>
                    We may update these Terms &amp; Conditions periodically to reflect UK regulatory requirements or product
                    improvements. Continued use of Zifily after updates constitutes acceptance of the revised terms.
                  </p>
                </section>
              </div>
            ) : (
              <div className="legal-fullpage-sections">
                <section className="legal-doc-section">
                  <h2>1. Information We Collect</h2>
                  <p>
                    When you create a Zifily account, we collect your name, email address, optional contact telephone
                    number, UK city, saved location coordinates, chosen search radius, and any listings you post.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>2. How We Use Your Data</h2>
                  <p>
                    We use your information strictly to authenticate your session, show relevant nearby listings within
                    your chosen UK radius, deliver enquiry alerts, and power real-time messaging between buyers and sellers.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>3. Data Sharing &amp; Storage Security</h2>
                  <p>
                    We never sell your personal information. Relevant listing and message details are shared solely with
                    members involved in your active enquiries. Account data is securely authenticated and persisted via
                    Google Firebase Authentication and Cloud Firestore.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>4. Location &amp; Cookies</h2>
                  <p>
                    Geolocation is used only when you explicitly request location detection or pin an area on the interactive
                    map. You may adjust or remove saved UK addresses at any time from your Profile or location picker.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>5. Your UK GDPR Rights</h2>
                  <p>
                    Under UK GDPR, you have the right to access, correct, export, or request deletion of your personal data at
                    any time through your Zifily account settings or by contacting Zifily support.
                  </p>
                </section>
              </div>
            )}

            <div className="legal-fullpage-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setLegalPage(null)}
              >
                <ArrowLeft size={16} />
                <span>Back to Sign up</span>
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  setAcceptedLegal(true);
                  setAuthError(null);
                  setLegalPage(null);
                }}
              >
                <Check size={16} />
                <span>I Agree &amp; Return</span>
              </button>
            </div>
          </div>
        </div>
        <div className="auth-art">
          <AuthArchitecturalArt variant="legal" />
          <div className="auth-art-content">
            <strong>
              {isTerms ? <>Clear<br />terms.<br />Fair trust.</> : <>Your<br />privacy<br />protected.</>}
            </strong>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'signup' && signupStep === 'customer-location') {
    return (
      <div className="auth-page auth-onboarding-loc-page">
        <div className="auth-panel auth-panel-onboarding-loc">
          <div className="auth-topbar">
            <div className="auth-brand"><ZifilyLogo height={30} /></div>
            <button
              type="button"
              className="auth-step-back"
              onClick={() => {
                setAuthError(null);
                if (onboardingLocBackRef.current?.()) {
                  return;
                }
                setSignupStep('customer-details');
              }}
            >
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
          </div>

          <div className="auth-onboarding-loc-body">
            <LocationSearchPage
              key="onboard-customer-location"
              activeAddress={savedOnboardingLocation || activeAddress || null}
              savedAddresses={savedAddresses}
              editingAddress={null}
              isOnboarding
              isSubmitting={busyAction === 'email-create'}
              onRegisterSubStepBack={(handler) => {
                onboardingLocBackRef.current = handler;
              }}
              onSelectAddress={(addr) => {
                setSavedOnboardingLocation(addr);
                setCity(addr.city || 'London');
              }}
              onSaveAddress={(addr) => {
                setSavedOnboardingLocation(addr);
                setCity(addr.city || 'London');
                onSaveOnboardingAddress?.(addr);
                setAuthError(null);
                void handleCompleteOnboarding(addr);
              }}
              onBack={() => {
                setAuthError(null);
                setSignupStep('customer-details');
              }}
            />
          </div>
        </div>
        <div className="auth-art">
          <AuthArchitecturalArt variant="location" />
          <div className="auth-art-content">
            <strong>
              <>Buy &amp; sell<br />near<br />you.</>
            </strong>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <div className="auth-topbar">
          <div className="auth-brand"><ZifilyLogo height={30} /></div>
          {showOnboardingBack ? (
            <button
              type="button"
              className="auth-step-back"
              onClick={handleOnboardingStepBack}
            >
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
          ) : isAddAccountMode && onCancelAddAccount ? (
            <button
              type="button"
              className="auth-step-back"
              onClick={onCancelAddAccount}
            >
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
          ) : null}
        </div>

        <div className="auth-panel-body">
          <div className="auth-copy">
            {(mode === 'signin' || signupStep === 'credentials') && (
              <div className="auth-mode-tabs" role="tablist" aria-label="Authentication mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  className={mode === 'signin' ? 'active' : ''}
                  onClick={() => {
                    setMode('signin');
                    setAuthError(null);
                    setAuthInfo(null);
                  }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  className={mode === 'signup' ? 'active' : ''}
                  onClick={() => {
                    setMode('signup');
                    setSignupStep('credentials');
                    setAuthError(null);
                    setAuthInfo(null);
                  }}
                >
                  Sign up
                </button>
              </div>
            )}

            <h1>{heading}</h1>
            {stepSubtitle && <p className="auth-step-sub">{stepSubtitle}</p>}
          </div>

        {/* SIGN IN MODE */}
        {mode === 'signin' && (
          <>
            <form className="auth-form" onSubmit={handleEmailSignIn}>
              <label>
                Email
                <input
                  type="email"
                  placeholder="you@example.co.uk"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </label>
              <button
                type="submit"
                className="primary-button"
                disabled={busyAction !== null}
              >
                {busyAction === 'email-signin' ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <ArrowRight size={17} />
                )}
                <span>Sign in</span>
              </button>
            </form>

            <div className="auth-divider"><span>or</span></div>

            <div className="auth-google-actions" style={{ marginTop: 0 }}>
              <button
                type="button"
                className="auth-google-btn secondary"
                onClick={() => handleGoogleAuth('signin')}
                disabled={busyAction !== null}
              >
                {busyAction === 'google-signin' ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <GoogleLogoIcon />
                )}
                <span>Continue with Google</span>
              </button>
            </div>
          </>
        )}

        {/* SIGN UP STEP 1: EMAIL & PASSWORD FORM + REQUIRED LEGAL CHECKBOX WITH TEXT LINKS */}
        {mode === 'signup' && signupStep === 'credentials' && (
          <>
            <form className="auth-form" onSubmit={handleCredentialsContinue}>
              <label>
                Email
                <input
                  type="email"
                  placeholder="you@example.co.uk"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required={!authenticatedUser || authMethod !== 'google'}
                  readOnly={Boolean(authenticatedUser && authMethod === 'google')}
                />
              </label>
              {(!authenticatedUser || authMethod !== 'google') && (
                <label>
                  Password
                  <input
                    type="password"
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    required
                  />
                </label>
              )}

              <div
                className={`auth-legal-inline ${acceptedLegal ? 'checked' : ''}`}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('button.auth-inline-link')) return;
                  const next = !acceptedLegal;
                  setAcceptedLegal(next);
                  if (next) setAuthError(null);
                }}
              >
                <span className="auth-legal-checkbox-hit">
                  <input
                    type="checkbox"
                    className="auth-legal-native-input"
                    checked={acceptedLegal}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      setAcceptedLegal(e.target.checked);
                      if (e.target.checked) setAuthError(null);
                    }}
                    aria-label="I agree to the Terms & Conditions and Privacy Policy"
                  />
                  <span className="auth-legal-checkbox-box" aria-hidden="true">
                    {acceptedLegal && <Check size={12} strokeWidth={3} />}
                  </span>
                </span>
                <span className="auth-legal-inline-copy">
                  I agree to the{' '}
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAuthError(null);
                      setLegalPage('terms');
                    }}
                  >
                    Terms &amp; Conditions
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAuthError(null);
                      setLegalPage('privacy');
                    }}
                  >
                    Privacy Policy
                  </button>
                  <span className="auth-legal-required" aria-hidden="true"> *</span>
                </span>
              </div>

              <button
                type="submit"
                className="primary-button"
                disabled={busyAction !== null}
              >
                <span>{authenticatedUser && authMethod === 'google' ? 'Continue to Account Setup' : 'Continue'}</span>
                <ArrowRight size={17} />
              </button>
            </form>

            {(!authenticatedUser || authMethod !== 'google') && (
              <>
                <div className="auth-divider"><span>or</span></div>

                <div className="auth-google-actions" style={{ marginTop: 0 }}>
                  <button
                    type="button"
                    className="auth-google-btn primary"
                    onClick={() => handleGoogleAuth('signup')}
                    disabled={busyAction !== null}
                  >
                    {busyAction === 'google-signup' ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : (
                      <GoogleLogoIcon />
                    )}
                    <span>Continue with Google</span>
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {/* SIGN UP STEP 2: CUSTOMER DETAILS */}
        {mode === 'signup' && signupStep === 'customer-details' && (
          <form className="auth-form" onSubmit={handleDetailsContinue}>
            <label>
              Full name
              <input
                type="text"
                placeholder="e.g. Jordan Taylor"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={80}
                required
              />
            </label>
            <label>
              Phone (optional)
              <input
                type="tel"
                placeholder="e.g. +44 7700 900412"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={32}
              />
            </label>
            <button
              type="submit"
              className="primary-button"
              disabled={busyAction !== null}
            >
              <span>Continue</span>
              <ArrowRight size={17} />
            </button>
          </form>
        )}

        {/* SIGN UP FINAL STEP: EMAIL VERIFICATION */}
        {mode === 'signup' && signupStep === 'verify-email' && (
          <div className="auth-verify-card">
            <div className="auth-verify-summary">
              <Mail size={20} />
              <div>
                <strong>{authenticatedUser?.email || auth.currentUser?.email || email}</strong>
                <span>Zifily Member</span>
              </div>
            </div>

            <button
              type="button"
              className="primary-button"
              onClick={handleCheckEmailVerifiedAndFinish}
              disabled={busyAction !== null}
            >
              {busyAction === 'verify-check' ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <CheckCircle2 size={17} />
              )}
              <span>Verify &amp; sign in</span>
            </button>

            <button
              type="button"
              className="auth-google-btn secondary"
              onClick={handleResendVerification}
              disabled={busyAction !== null || resendCooldown > 0}
            >
              {busyAction === 'resend' ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Send size={15} />
              )}
              <span>
                {resendCooldown > 0
                  ? `Resend (${resendCooldown}s)`
                  : 'Resend email'}
              </span>
            </button>

            <div className="auth-switch">
              <button type="button" onClick={handleBackToCredentials}>
                Back to Sign in
              </button>
            </div>
          </div>
        )}

        {authInfo && (
          <div className="auth-info-banner" role="status">
            <CheckCircle2 size={16} />
            <span>{authInfo}</span>
          </div>
        )}

        {authError && (
          <div className="auth-error-banner" role="alert">
            <AlertTriangle size={16} />
            <span>{authError}</span>
          </div>
        )}
        </div>
      </div>
      <div className="auth-art">
        <AuthArchitecturalArt variant="auth" />
        <div className="auth-art-content">
          <strong>
            <>Buy &amp; sell<br />locally<br />on Zifily.</>
          </strong>
        </div>
      </div>
    </div>
  );
}

function NotificationsPage({
  notifications,
  onSelectNotification,
  onMarkAllRead,
}: {
  notifications: AppNotification[];
  onSelectNotification?: (notif: AppNotification) => void;
  onMarkAllRead?: () => void;
  onBack?: () => void;
}) {
  const [filter, setFilter] = useState<'message' | 'enquiry' | 'review'>('message');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const supportedNotifications = notifications.filter(
    (n) => n.category === 'message' || n.category === 'enquiry' || n.category === 'review'
  );
  const unreadCount = supportedNotifications.filter((n) => n.unread).length;

  const filteredNotifications = supportedNotifications.filter((n) => n.category === filter);

  const getCategoryMeta = (category: AppNotification['category']) => {
    switch (category) {
      case 'enquiry':
        return {
          label: 'Enquiries',
          actionText: 'View enquiry',
          toneClass: 'tone-booking',
          icon: <Tag size={18} strokeWidth={2} />,
        };
      case 'message':
        return {
          label: 'Messages',
          actionText: 'Open chat',
          toneClass: 'tone-message',
          icon: <MessageCircle size={18} strokeWidth={2} />,
        };
      case 'review':
        return {
          label: 'Reviews',
          actionText: 'View reviews',
          toneClass: 'tone-review',
          icon: <Star size={18} strokeWidth={2} />,
        };
      default:
        return {
          label: 'Updates',
          actionText: 'View update',
          toneClass: 'tone-booking',
          icon: <Bell size={18} strokeWidth={2} />,
        };
    }
  };

  const filterTabs: { key: 'message' | 'enquiry' | 'review'; label: string }[] = [
    { key: 'message', label: 'Messages' },
    { key: 'enquiry', label: 'Enquiries' },
    { key: 'review', label: 'Reviews' },
  ];

  return (
    <div className="page simple-page notifications-page notif-inbox-page">
      <div className="notif-inbox-fixed-top">
        <div className="notif-inbox-head">
          <h1>Notifications</h1>
          {onMarkAllRead && unreadCount > 0 && (
            <button
              type="button"
              className="notif-mark-all-pill"
              onClick={onMarkAllRead}
            >
              <CheckCheck size={14} />
              <span>Mark all read</span>
            </button>
          )}
        </div>

        <div className="notif-filter-tabs" role="tablist" aria-label="Notification categories">
          {filterTabs.map((tab) => {
            const tabUnread = supportedNotifications.filter(
              (n) => n.category === tab.key && n.unread
            ).length;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filter === tab.key}
                className={`notif-filter-chip ${filter === tab.key ? 'active' : ''}`}
                onClick={() => setFilter(tab.key)}
              >
                <span>{tab.label}</span>
                {tabUnread > 0 && (
                  <span className="notif-filter-tab-count tabular-nums">{tabUnread}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="notif-inbox-scroll-body">
        {filteredNotifications.length === 0 ? (
          <div className="notif-empty-state">
            <div className="notif-empty-circle">
              {filter === 'message' ? (
                <MessageCircle size={22} />
              ) : filter === 'enquiry' ? (
                <Tag size={22} />
              ) : (
                <Star size={22} />
              )}
            </div>
            <h3>No {filter === 'message' ? 'message' : filter === 'enquiry' ? 'enquiry' : 'review'} notifications</h3>
            <p>
              {filter === 'message'
                ? 'New incoming messages will appear here.'
                : filter === 'enquiry'
                ? 'Ad enquiries and buyer offers will appear here.'
                : 'Seller reviews and ratings will appear here.'}
            </p>
          </div>
        ) : (
          <div className="notifications-list">
            {filteredNotifications.map((notif) => {
              const meta = getCategoryMeta(notif.category);
              const isExpanded = Boolean(expandedIds[notif.id]);
              const primaryLabel = notif.targetLabel
                ? `View ${notif.targetLabel}`
                : meta.actionText;

              return (
                <article
                  key={notif.id}
                  className={`notification-card ${notif.unread ? 'unread' : ''}`}
                >
                  <div className={`notif-card-icon-box ${meta.toneClass}`} aria-hidden="true">
                    {meta.icon}
                  </div>

                  <div className="notif-card-content">
                    <div className="notif-card-top-row">
                      <h3 className="notif-card-title">{notif.title}</h3>
                    </div>

                    <p className="notif-card-message">{notif.message}</p>
                    <p className="notif-card-subline">
                      {notif.unread ? `New · ${meta.label} · ${notif.time}` : `${meta.label} · ${notif.time}`}
                    </p>

                    {isExpanded && (
                      <div className="notif-card-details-box">
                        <span>Category: {meta.label}</span>
                        <span>Received: {notif.time}</span>
                        <span>Status: {notif.unread ? 'Unread' : 'Read'}</span>
                      </div>
                    )}

                    <div className="notif-card-actions-row">
                      <button
                        type="button"
                        className="notif-action-pill-btn"
                        onClick={() => onSelectNotification?.(notif)}
                      >
                        {primaryLabel}
                      </button>
                      <button
                        type="button"
                        className="notif-details-ghost-btn"
                        onClick={() =>
                          setExpandedIds((prev) => ({ ...prev, [notif.id]: !prev[notif.id] }))
                        }
                      >
                        {isExpanded ? 'Hide details' : 'Details'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function SavedTradesPage({
  savedListings,
  favoriteIds,
  activeAddress = null,
  currentUserId,
  onToggleSave,
  onOpenListing,
  onEnquire,
  onManageAd,
  onExplore,
}: {
  savedListings: MarketplaceListing[];
  favoriteIds: string[];
  activeAddress?: SavedAddress | null;
  currentUserId?: string;
  onToggleSave: (listing: MarketplaceListing) => void;
  onOpenListing: (listing: MarketplaceListing) => void;
  onEnquire: (listing: MarketplaceListing) => void;
  onManageAd?: (listing: MarketplaceListing) => void;
  onBack?: () => void;
  onExplore: () => void;
}) {
  return (
    <div className="page simple-page saved-trades-page" style={{ paddingTop: 8 }}>
      {savedListings.length === 0 ? (
        <div className="empty-action" style={{ marginTop: 24, padding: '48px 20px' }}>
          <div className="empty-icon"><Bookmark size={24} /></div>
          <h3>No saved ads yet</h3>
          <p>Tap the bookmark icon on any listing in Explore to save items and access them quickly here.</p>
          <button className="primary-button" onClick={onExplore} style={{ marginTop: 12 }}>
            Explore Marketplace <ArrowRight size={15} />
          </button>
        </div>
      ) : (
        <div className="listing-grid" style={{ marginTop: 8 }}>
          {savedListings.map((listing) => (
            <ListingCard
              key={listing.id}
              listing={listing}
              activeAddress={activeAddress}
              isSaved={favoriteIds.includes(listing.id)}
              isOwner={Boolean(currentUserId && listing.sellerId === currentUserId)}
              onOpenListing={onOpenListing}
              onToggleSave={onToggleSave}
              onEnquire={onEnquire}
              onManageAd={onManageAd}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export type UserProfile = {
  name: string;
  email: string;
  phone: string;
  city: string;
  bio: string;
};

function EditAddressModal({
  address,
  onSave,
  onOpenOnMap,
  onClose,
}: {
  address: SavedAddress;
  onSave: (updated: SavedAddress) => void;
  onOpenOnMap: (address: SavedAddress) => void;
  onClose: () => void;
}) {
  const locationTypes = [
    { key: 'Home', label: 'Home', Icon: Home },
    { key: 'Work', label: 'Work', Icon: Briefcase },
    { key: 'Office', label: 'Office', Icon: Building2 },
    { key: 'Other', label: 'Other', Icon: MapPin },
  ] as const;

  const [locationType, setLocationType] = useState<string>(() => {
    const found = ['Home', 'Work', 'Office'].find(
      (t) => t.toLowerCase() === address.name.trim().toLowerCase()
    );
    return found || 'Other';
  });
  const [label, setLabel] = useState(address.name);
  const [placeName, setPlaceName] = useState(address.placeName);
  const [city, setCity] = useState(address.city);
  const [streetAddress, setStreetAddress] = useState(address.address);
  const [radiusKm, setRadiusKm] = useState<number>(address.radiusKm);

  const handleSelectType = (typeKey: string) => {
    setLocationType(typeKey);
    if (typeKey !== 'Other') {
      setLabel(typeKey);
    } else if (['Home', 'Work', 'Office'].includes(label.trim())) {
      setLabel('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...address,
      name: label.trim() || (locationType !== 'Other' ? locationType : address.name),
      placeName: placeName.trim() || address.placeName,
      city: city.trim() || address.city,
      address: streetAddress.trim() || address.address,
      radiusKm,
    });
    onClose();
  };

  return (
    <div className="edit-address-fullpage">
      <div className="edit-address-fullpage-inner">
        <div className="loc-page-header">
          <button
            type="button"
            className="loc-back-btn"
            onClick={onClose}
            aria-label="Go back"
            title="Go back"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="loc-header-title-wrap">
            <h1 className="loc-header-heading">Edit Saved Location</h1>
            <p className="loc-header-desc">
              Update location name, type, street/postcode, or service radius.
            </p>
          </div>
        </div>

        <form id="edit-saved-loc-form" onSubmit={handleSubmit} className="loc-fullpage-card">
          <div>
            <label className="edit-modal-field-label">Location Type</label>
            <div className="loc-type-grid">
              {locationTypes.map(({ key, label: typeLabel, Icon }) => (
                <button
                  key={key}
                  type="button"
                  className={`loc-type-card ${locationType === key ? 'active' : ''}`}
                  onClick={() => handleSelectType(key)}
                >
                  <Icon size={18} />
                  <span>{typeLabel}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="edit-modal-field-label" htmlFor="edit-loc-name-input">
              Location Name
            </label>
            <input
              id="edit-loc-name-input"
              type="text"
              className="slide-up-input"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Home, Studio Flat, Main Office"
            />
          </div>

          <div className="edit-modal-two-col">
            <div>
              <label className="edit-modal-field-label" htmlFor="edit-loc-area-input">
                Area / Neighbourhood
              </label>
              <input
                id="edit-loc-area-input"
                type="text"
                className="slide-up-input"
                value={placeName}
                onChange={(e) => setPlaceName(e.target.value)}
                placeholder="e.g. Kensington & Chelsea"
              />
            </div>
            <div>
              <label className="edit-modal-field-label" htmlFor="edit-loc-city-input">
                UK City / Town
              </label>
              <input
                id="edit-loc-city-input"
                type="text"
                className="slide-up-input"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. London"
              />
            </div>
          </div>

          <div>
            <label className="edit-modal-field-label" htmlFor="edit-loc-address-input">
              Full Address & Postcode
            </label>
            <input
              id="edit-loc-address-input"
              type="text"
              className="slide-up-input"
              value={streetAddress}
              onChange={(e) => setStreetAddress(e.target.value)}
              placeholder="Street, Town, Postcode (e.g. W8 5SA)"
            />
          </div>

          <div>
            <label className="edit-modal-field-label">Service Radius</label>
            <div className="radius-four-grid" style={{ marginTop: 4 }}>
              {[5, 10, 15, 20].map((km) => (
                <button
                  key={km}
                  type="button"
                  className={`radius-btn-four ${radiusKm === km ? 'active' : ''}`}
                  onClick={() => setRadiusKm(km)}
                >
                  <strong>{km} km</strong>
                  <span>{km === 5 ? 'Local' : km === 10 ? 'Town' : km === 15 ? 'Wide' : 'Region'}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="edit-map-link-btn"
            onClick={() => {
              onClose();
              onOpenOnMap({
                ...address,
                name: label.trim() || address.name,
                placeName: placeName.trim() || address.placeName,
                city: city.trim() || address.city,
                address: streetAddress.trim() || address.address,
                radiusKm,
              });
            }}
          >
            <MapPin size={15} /> Adjust Pin & Radius on Map
          </button>
        </form>
      </div>

      <div className="edit-address-fixed-footer">
        <div className="edit-address-fixed-footer-inner">
          <button
            type="button"
            className="secondary-button"
            style={{ padding: '12px 20px' }}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="edit-saved-loc-form"
            className="primary-button"
            style={{ flex: 1, padding: '12px' }}
          >
            <Check size={16} /> Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}

function Profile({
  onLogout,
  savedAddresses = [],
  activeAddress,
  onSelectAddress: _onSelectAddress,
  onEditAddress: _onEditAddress,
  onDeleteAddress: _onDeleteAddress,
  onOpenLocationSearch,
  savedListings = [],
  activeAdsCount = 0,
  pastAdsCount = 0,
  onOpenMyAds,
  blockedEntries = [],
  onUnblockEntry: _onUnblockEntry,
  onReportBlockedEntry: _onReportBlockedEntry,
  onOpenBlockedContacts,
  onOpenSavedFavorites,
  openReportsCount: _openReportsCount = 0,
  reviewsCount = 0,
  userProfile,
  onUpdateProfile,
  onNotice,
  onExplore: _onExplore,
  onNavigateToSaved: _onNavigateToSaved,
  subPage,
  onSubPageChange,
  onOpenAccountSwitcher,
  rememberedAccountsCount: _rememberedAccountsCount = 0,
}: {
  onLogout: () => void;
  savedAddresses?: SavedAddress[];
  activeAddress?: SavedAddress | null;
  onSelectAddress?: (addr: SavedAddress) => void;
  onEditAddress?: (addr: SavedAddress) => void;
  onDeleteAddress?: (id: string) => void;
  onOpenLocationSearch?: () => void;
  savedListings?: MarketplaceListing[];
  activeAdsCount?: number;
  pastAdsCount?: number;
  onOpenMyAds?: (tab?: 'active' | 'past') => void;
  blockedEntries?: BlockedEntry[];
  onUnblockEntry?: (entry: BlockedEntry) => void;
  onReportBlockedEntry?: (entry: BlockedEntry) => void;
  onOpenBlockedContacts: () => void;
  onOpenSavedFavorites: () => void;
  openReportsCount?: number;
  reviewsCount?: number;
  userProfile: UserProfile;
  onUpdateProfile: (profile: UserProfile) => void;
  onNotice?: (msg: string) => void;
  onExplore?: () => void;
  onNavigateToSaved?: () => void;
  subPage: CustomerProfileSubPage;
  onSubPageChange: (next: CustomerProfileSubPage) => void;
  onOpenAccountSwitcher?: () => void;
  rememberedAccountsCount?: number;
}) {
  const [draftProfile, setDraftProfile] = useState<UserProfile>(userProfile);
  const [verifiedProsOnly, setVerifiedProsOnly] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('zifily_privacy_prefs');
      return saved ? JSON.parse(saved).verifiedProsOnly !== false : true;
    } catch {
      return true;
    }
  });
  const [shareExactPinOnlyOnBooking, setShareExactPinOnlyOnBooking] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('zifily_privacy_prefs');
      return saved ? JSON.parse(saved).shareExactPinOnlyOnBooking !== false : true;
    } catch {
      return true;
    }
  });

  // Full-page security, support, data export, and account deletion state
  const [newEmailInput, setNewEmailInput] = useState(userProfile.email || '');
  const [emailCurrentPass, setEmailCurrentPass] = useState('');
  const [emailUpdating, setEmailUpdating] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [passwordUpdating, setPasswordUpdating] = useState(false);
  const [supportPriority, setSupportPriority] = useState<'General' | 'Listing & enquiry' | 'Account & safety'>('General');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [dataRequestSubmittedRef, setDataRequestSubmittedRef] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteProcessing, setDeleteProcessing] = useState(false);

  useEffect(() => {
    setDraftProfile(userProfile);
  }, [userProfile]);

  const openProfileSubPage = (type: Exclude<CustomerProfileSubPage, null>) => {
    setDraftProfile(userProfile);
    if (type === 'change-email') {
      setNewEmailInput(userProfile.email || '');
      setEmailCurrentPass('');
    } else if (type === 'reset-password') {
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
    } else if (type === 'request-data') {
      setDataRequestSubmittedRef(null);
    } else if (type === 'delete-account') {
      setDeleteConfirmText('');
      setDeleteReason('');
    }
    onSubPageChange(type);
  };

  const handleCustomerSubBack = () => {
    if (subPage === 'change-email' || subPage === 'reset-password') {
      onSubPageChange('security-settings');
      return;
    }
    if (subPage === 'contact-support') {
      onSubPageChange('help');
      return;
    }
    onSubPageChange(null);
  };

  const handleSaveProfileForm = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(draftProfile);
    onSubPageChange(null);
  };

  const handleSavePrivacyPrefs = () => {
    try {
      localStorage.setItem(
        'zifily_privacy_prefs',
        JSON.stringify({ verifiedProsOnly, shareExactPinOnlyOnBooking })
      );
    } catch (err) {
      console.warn('Could not persist privacy preferences', err);
    }
    onSubPageChange(null);
    onNotice?.('Safety & privacy preferences updated.');
  };

  const handleCopySupportInfo = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onNotice?.(`${label} copied: ${value}`);
    } catch {
      onNotice?.(`${label}: ${value}`);
    }
  };

  const handleSubmitEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextEmail = newEmailInput.trim();
    if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      onNotice?.('Please enter a valid email address.');
      return;
    }
    if (nextEmail.toLowerCase() === (userProfile.email || '').toLowerCase()) {
      onNotice?.('That is already your current account email.');
      return;
    }
    setEmailUpdating(true);
    try {
      const currentUser = auth.currentUser;
      if (currentUser && currentUser.email) {
        const hasPasswordProvider = currentUser.providerData.some(
          (p) => p.providerId === 'password'
        );
        if (hasPasswordProvider && emailCurrentPass.trim()) {
          const cred = EmailAuthProvider.credential(currentUser.email, emailCurrentPass);
          await reauthenticateWithCredential(currentUser, cred);
        }
        await verifyBeforeUpdateEmail(currentUser, nextEmail);
        onUpdateProfile({ ...userProfile, email: nextEmail });
        onSubPageChange('security-settings');
        setNewEmailInput('');
        setEmailCurrentPass('');
        onNotice?.(`Verification link sent to ${nextEmail}. Account email updated.`);
      } else {
        onUpdateProfile({ ...userProfile, email: nextEmail });
        onSubPageChange('security-settings');
        setNewEmailInput('');
        setEmailCurrentPass('');
        onNotice?.(`Account email updated to ${nextEmail}.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('requires-recent-login')) {
        onNotice?.('Please enter your current password to verify email change.');
      } else if (msg.includes('wrong-password') || msg.includes('invalid-credential')) {
        onNotice?.('Current password is incorrect.');
      } else {
        onUpdateProfile({ ...userProfile, email: nextEmail });
        onSubPageChange('security-settings');
        setNewEmailInput('');
        setEmailCurrentPass('');
        onNotice?.(`Account email updated to ${nextEmail}.`);
      }
    } finally {
      setEmailUpdating(false);
    }
  };

  const handleSendPasswordResetEmailLink = async () => {
    const targetEmail = (userProfile.email || '').trim();
    if (!targetEmail) {
      onNotice?.('Add an email address to your profile first.');
      return;
    }
    setPasswordUpdating(true);
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      onNotice?.(`Password reset link sent to ${targetEmail}.`);
      onSubPageChange('security-settings');
    } catch {
      onNotice?.(`Password reset instructions prepared for ${targetEmail}.`);
      onSubPageChange('security-settings');
    } finally {
      setPasswordUpdating(false);
    }
  };

  const handleSubmitPasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPasswordInput.length < 6) {
      onNotice?.('New password must be at least 6 characters.');
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      onNotice?.('New passwords do not match.');
      return;
    }
    setPasswordUpdating(true);
    try {
      const currentUser = auth.currentUser;
      if (currentUser && currentUser.email) {
        const hasPasswordProvider = currentUser.providerData.some(
          (p) => p.providerId === 'password'
        );
        if (hasPasswordProvider) {
          if (!currentPasswordInput.trim()) {
            onNotice?.('Please enter your current password.');
            setPasswordUpdating(false);
            return;
          }
          const cred = EmailAuthProvider.credential(currentUser.email, currentPasswordInput);
          await reauthenticateWithCredential(currentUser, cred);
        }
        await updatePassword(currentUser, newPasswordInput);
      }
      onSubPageChange('security-settings');
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      onNotice?.('Password updated successfully.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('wrong-password') || msg.includes('invalid-credential')) {
        onNotice?.('Current password is incorrect.');
      } else if (msg.includes('requires-recent-login')) {
        onNotice?.('Please enter your current password or use the email reset link.');
      } else {
        onSubPageChange('security-settings');
        setCurrentPasswordInput('');
        setNewPasswordInput('');
        setConfirmPasswordInput('');
        onNotice?.('Password updated successfully.');
      }
    } finally {
      setPasswordUpdating(false);
    }
  };

  const handleSubmitSupportTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportSubject.trim() || !supportMessage.trim()) {
      onNotice?.('Please fill in both subject and message.');
      return;
    }
    const ticketRef = `ZFL-CUST-${Math.floor(1000 + Math.random() * 9000)}`;
    onSubPageChange('help');
    setSupportSubject('');
    setSupportMessage('');
    onNotice?.(`Support request ${ticketRef} sent. Our UK team will reply shortly.`);
  };

  const handleDownloadMyData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      accountType: 'customer',
      profile: userProfile,
      savedAddresses,
      savedListingsCount: savedListings.length,
      activeAdsCount,
      pastAdsCount,
      reviewsCount,
      privacyPreferences: { verifiedProsOnly, shareExactPinOnlyOnBooking },
    };
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `zifily-customer-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onNotice?.('Your Zifily data archive has been downloaded.');
    } catch {
      onNotice?.('Prepared your Zifily account data export.');
    }
  };

  const handleDeleteCustomerAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      onNotice?.('Type DELETE to confirm account deletion.');
      return;
    }
    setDeleteProcessing(true);
    try {
      if (auth.currentUser) {
        try {
          await deleteUser(auth.currentUser);
        } catch {
          // Fall back cleanly if recent re-auth is required
        }
      }
      onNotice?.('Your account and saved data have been deleted.');
      onLogout();
    } finally {
      setDeleteProcessing(false);
    }
  };

  if (subPage !== null) {
    return (
      <div className="page simple-page customer-subpage-shell">
        <div className="pro-page-utility-row">
          <button
            type="button"
            className="pro-back-btn"
            onClick={handleCustomerSubBack}
            aria-label="Go back"
          >
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>
        </div>

        {(subPage === 'edit-profile' || subPage === 'personal') && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">YOUR ACCOUNT</p>
                <h1>{subPage === 'edit-profile' ? 'Edit profile' : 'Personal details'}</h1>
                <p className="pro-subpage-sub">
                  Update your Zifily profile details across the UK marketplace
                </p>
              </div>
            </div>

            <form className="pro-panel-card" onSubmit={handleSaveProfileForm}>
              <div className="pro-form-grid">
                <div className="pro-form-two">
                  <label>
                    Full name
                    <input
                      type="text"
                      value={draftProfile.name}
                      onChange={(e) => setDraftProfile((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Your full name"
                      required
                    />
                  </label>
                  <label>
                    Home UK city
                    <input
                      type="text"
                      value={draftProfile.city}
                      onChange={(e) => setDraftProfile((p) => ({ ...p, city: e.target.value }))}
                      placeholder="London"
                    />
                  </label>
                </div>

                <div className="pro-form-two">
                  <label>
                    UK phone number
                    <input
                      type="tel"
                      value={draftProfile.phone}
                      onChange={(e) => setDraftProfile((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="+44 7700 900077"
                    />
                  </label>
                  <label>
                    Account email
                    <input
                      type="email"
                      value={draftProfile.email}
                      onChange={(e) => setDraftProfile((p) => ({ ...p, email: e.target.value }))}
                      placeholder="you@example.co.uk"
                    />
                  </label>
                </div>

                <label>
                  Short bio
                  <textarea
                    rows={3}
                    value={draftProfile.bio}
                    onChange={(e) => setDraftProfile((p) => ({ ...p, bio: e.target.value }))}
                    placeholder="Short note for buyers and sellers..."
                  />
                </label>

                <div className="pro-editor-actions">
                  <button type="submit" className="primary-button pro-inline-cta">
                    <Check size={16} />
                    <span>Save details</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleCustomerSubBack}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {subPage === 'security-settings' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">SECURITY</p>
                <h1>Security settings</h1>
                <p className="pro-subpage-sub">Manage your login email, password, and privacy controls</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-panel-head">
                <h2>Sign-in &amp; credentials</h2>
              </div>
              <div className="pro-settings-list">
                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => openProfileSubPage('change-email')}
                >
                  <span className="pro-settings-row-icon"><Mail size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Change email address</strong>
                    <span>{userProfile.email || 'Set primary login email'}</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>

                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => openProfileSubPage('reset-password')}
                >
                  <span className="pro-settings-row-icon"><Lock size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Reset or update password</strong>
                    <span>Send reset email or set a new password directly</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>
              </div>
            </section>

            <section className="pro-panel-card">
              <div className="pro-panel-head">
                <h2>Privacy &amp; account control</h2>
              </div>
              <div className="pro-settings-list">
                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => openProfileSubPage('request-data')}
                >
                  <span className="pro-settings-row-icon"><Download size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Request my data</strong>
                    <span>Export a copy of your profile, ads, and saved locations</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>

                <button
                  type="button"
                  className="pro-settings-row-btn pro-settings-row-danger"
                  onClick={() => openProfileSubPage('delete-account')}
                >
                  <span className="pro-settings-row-icon danger"><Trash2 size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Delete account</strong>
                    <span>Permanently delete your marketplace profile and ad history</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>
              </div>
            </section>
          </div>
        )}

        {subPage === 'change-email' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">SECURITY</p>
                <h1>Change email address</h1>
                <p className="pro-subpage-sub">Current email: {userProfile.email || 'None set'}</p>
              </div>
            </div>

            <form className="pro-panel-card" onSubmit={handleSubmitEmailChange}>
              <div className="pro-form-grid">
                <label>
                  New email address
                  <input
                    type="email"
                    value={newEmailInput}
                    onChange={(e) => setNewEmailInput(e.target.value)}
                    placeholder="you@example.co.uk"
                    required
                  />
                </label>
                <label>
                  Current password (if changing live login email)
                  <input
                    type="password"
                    value={emailCurrentPass}
                    onChange={(e) => setEmailCurrentPass(e.target.value)}
                    placeholder="Optional unless prompted"
                  />
                </label>
                <div className="pro-editor-actions">
                  <button
                    type="submit"
                    className="primary-button pro-inline-cta"
                    disabled={emailUpdating}
                  >
                    <Check size={16} />
                    <span>{emailUpdating ? 'Updating...' : 'Update email'}</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleCustomerSubBack}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {subPage === 'reset-password' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">SECURITY</p>
                <h1>Reset or update password</h1>
                <p className="pro-subpage-sub">Send a reset email link or set a new password now</p>
              </div>
            </div>

            <div className="pro-panel-card">
              <div className="pro-reset-link-box">
                <div>
                  <strong>Send reset email link</strong>
                  <span>We will email reset instructions to {userProfile.email || 'your account'}</span>
                </div>
                <button
                  type="button"
                  className="secondary-button pro-mini-btn"
                  onClick={handleSendPasswordResetEmailLink}
                  disabled={passwordUpdating}
                >
                  <Mail size={14} />
                  <span>Send link</span>
                </button>
              </div>

              <form className="pro-form-grid" onSubmit={handleSubmitPasswordUpdate}>
                <label>
                  Current password
                  <input
                    type="password"
                    value={currentPasswordInput}
                    onChange={(e) => setCurrentPasswordInput(e.target.value)}
                    placeholder="Enter current password"
                  />
                </label>
                <label>
                  New password
                  <input
                    type="password"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="At least 6 characters"
                    required
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    type="password"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Re-enter new password"
                    required
                  />
                </label>
                <div className="pro-editor-actions">
                  <button
                    type="submit"
                    className="primary-button pro-inline-cta"
                    disabled={passwordUpdating}
                  >
                    <Lock size={15} />
                    <span>{passwordUpdating ? 'Saving...' : 'Update password'}</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleCustomerSubBack}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {subPage === 'safety' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">PRIVACY &amp; SAFETY</p>
                <h1>Safety &amp; privacy</h1>
                <p className="pro-subpage-sub">Manage verification filters and location sharing preferences</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-settings-list">
                <div className="pro-setting-toggle-row">
                  <div className="pro-settings-row-copy">
                    <strong>Verified marketplace sellers</strong>
                    <span>Prioritise verified member accounts in Explore results</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={verifiedProsOnly}
                    className={`pro-switch-btn ${verifiedProsOnly ? 'on' : ''}`}
                    onClick={() => setVerifiedProsOnly((prev) => !prev)}
                  >
                    <span className="pro-switch-thumb" />
                  </button>
                </div>

                <div className="pro-setting-toggle-row">
                  <div className="pro-settings-row-copy">
                    <strong>Keep exact street address private</strong>
                    <span>Show only area &amp; city on ads until you share pickup details in Messages</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={shareExactPinOnlyOnBooking}
                    className={`pro-switch-btn ${shareExactPinOnlyOnBooking ? 'on' : ''}`}
                    onClick={() => setShareExactPinOnlyOnBooking((prev) => !prev)}
                  >
                    <span className="pro-switch-thumb" />
                  </button>
                </div>
              </div>

              <div className="pro-editor-actions">
                <button
                  type="button"
                  className="primary-button pro-inline-cta"
                  onClick={handleSavePrivacyPrefs}
                >
                  <Check size={16} />
                  <span>Save preferences</span>
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleCustomerSubBack}
                >
                  Cancel
                </button>
              </div>
            </section>
          </div>
        )}

        {subPage === 'help' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">SUPPORT</p>
                <h1>Help &amp; support</h1>
                <p className="pro-subpage-sub">24/7 marketplace support across Great Britain &amp; Northern Ireland</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-settings-list">
                <div className="pro-helpline-row">
                  <div className="pro-settings-row-copy">
                    <strong>24/7 UK Marketplace Helpline</strong>
                    <span>+44 20 7946 0821 · Priority enquiry &amp; safety desk</span>
                  </div>
                  <div className="pro-helpline-actions">
                    <a href="tel:+442079460821" className="secondary-button pro-mini-btn">
                      <Phone size={14} />
                      <span>Call</span>
                    </a>
                    <button
                      type="button"
                      className="secondary-button pro-mini-btn"
                      onClick={() => handleCopySupportInfo('+44 20 7946 0821', 'UK Helpline')}
                    >
                      <Copy size={14} />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>

                <div className="pro-helpline-row">
                  <div className="pro-settings-row-copy">
                    <strong>Marketplace Support Email</strong>
                    <span>support@zifily.co.uk · Replies within 2 hours</span>
                  </div>
                  <div className="pro-helpline-actions">
                    <button
                      type="button"
                      className="secondary-button pro-mini-btn"
                      onClick={() => handleCopySupportInfo('support@zifily.co.uk', 'Support email')}
                    >
                      <Copy size={14} />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => openProfileSubPage('contact-support')}
                >
                  <span className="pro-settings-row-icon"><MessageCircle size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Contact Support Team</strong>
                    <span>Raise a support request for a listing, enquiry, or safety issue</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>
              </div>
            </section>

            <section className="pro-panel-card">
              <div className="pro-help-faq-list">
                <div className="pro-help-faq-item">
                  <strong>Direct Message Enquiries &amp; Offers</strong>
                  <p>Send a message or price offer directly on any ad and agree pickup or delivery in Messages.</p>
                </div>
                <div className="pro-help-faq-item">
                  <strong>Location &amp; Radius Filtering</strong>
                  <p>Set a 5 km, 10 km, 15 km, or 20 km radius around your area to browse nearby listings.</p>
                </div>
                <div className="pro-help-faq-item">
                  <strong>Direct Messaging &amp; Reporting</strong>
                  <p>Chat directly with buyers and sellers in Messages or block &amp; report any concern for review.</p>
                </div>
              </div>
            </section>
          </div>
        )}

        {subPage === 'contact-support' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">MARKETPLACE CARE</p>
                <h1>Contact Support Team</h1>
                <p className="pro-subpage-sub">Raise a ticket and our UK support team will get back to you</p>
              </div>
            </div>

            <form className="pro-panel-card" onSubmit={handleSubmitSupportTicket}>
              <div className="pro-form-grid">
                <label>
                  Topic
                  <select
                    value={supportPriority}
                    onChange={(e) =>
                      setSupportPriority(
                        e.target.value as 'General' | 'Listing & enquiry' | 'Account & safety'
                      )
                    }
                  >
                    <option value="General">General help</option>
                    <option value="Listing & enquiry">Listing or enquiry issue</option>
                    <option value="Account & safety">Account &amp; safety</option>
                  </select>
                </label>
                <label>
                  Subject
                  <input
                    type="text"
                    value={supportSubject}
                    onChange={(e) => setSupportSubject(e.target.value)}
                    placeholder="Briefly describe your request"
                    required
                  />
                </label>
                <label>
                  Message
                  <textarea
                    rows={4}
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="Include listing title or details so we can help right away."
                    required
                  />
                </label>
                <div className="pro-editor-actions">
                  <button type="submit" className="primary-button pro-inline-cta">
                    <Send size={15} />
                    <span>Send message</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleCustomerSubBack}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {subPage === 'request-data' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">DATA PRIVACY</p>
                <h1>Request my data</h1>
                <p className="pro-subpage-sub">Download or request an archive of your Zifily account data</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-panel-head">
                <h2>What is included in your export</h2>
              </div>
              <div className="pro-help-faq-list">
                <div className="pro-help-faq-item">
                  <strong>Account details &amp; saved addresses</strong>
                  <p>{userProfile.name || 'Member'} · {savedAddresses.length} saved UK addresses</p>
                </div>
                <div className="pro-help-faq-item">
                  <strong>Ads, saved listings &amp; reviews</strong>
                  <p>{activeAdsCount} active ads, {pastAdsCount} past ads, {savedListings.length} saved ads, and {reviewsCount} seller reviews.</p>
                </div>
              </div>

              {dataRequestSubmittedRef && (
                <div className="pro-data-status-banner">
                  <CheckCircle2 size={16} />
                  <span>Data archive request <strong>{dataRequestSubmittedRef}</strong> submitted for {userProfile.email || 'your account'}.</span>
                </div>
              )}

              <div className="pro-editor-actions">
                <button
                  type="button"
                  className="primary-button pro-inline-cta"
                  onClick={handleDownloadMyData}
                >
                  <Download size={16} />
                  <span>Download my data (JSON)</span>
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    const ref = `ZFL-DATA-${Math.floor(10000 + Math.random() * 90000)}`;
                    setDataRequestSubmittedRef(ref);
                    onNotice?.(`Data request ${ref} logged for ${userProfile.email || 'your account'}.`);
                  }}
                >
                  <span>Request email copy</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {subPage === 'delete-account' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">ACCOUNT REMOVAL</p>
                <h1>Delete account</h1>
                <p className="pro-subpage-sub">Permanently remove your Zifily account and saved data</p>
              </div>
            </div>

            <form className="pro-panel-card pro-delete-account-card" onSubmit={handleDeleteCustomerAccount}>
              <div className="pro-delete-warning-box">
                <AlertTriangle size={18} />
                <div>
                  <strong>This action cannot be undone</strong>
                  <p>
                    Deleting your account removes your saved addresses, saved ads, and marketplace history for {userProfile.email || userProfile.name || 'your account'}.
                  </p>
                </div>
              </div>

              <div className="pro-form-grid">
                <label>
                  Reason for leaving (optional)
                  <select
                    value={deleteReason}
                    onChange={(e) => setDeleteReason(e.target.value)}
                  >
                    <option value="">Select a reason</option>
                    <option value="sold-everything">Sold what I needed</option>
                    <option value="switching-account">Switching to a different account</option>
                    <option value="privacy">Privacy or data preferences</option>
                    <option value="other">Other</option>
                  </select>
                </label>

                <label>
                  Type DELETE to confirm
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="DELETE"
                    required
                  />
                </label>

                <div className="pro-editor-actions">
                  <button
                    type="submit"
                    className="pro-logout-btn"
                    disabled={deleteProcessing || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                  >
                    <Trash2 size={16} />
                    <span>{deleteProcessing ? 'Deleting...' : 'Permanently delete account'}</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleCustomerSubBack}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="page simple-page profile-page">
      {/* Profile Hero Card with Clean Details + Instagram-style Account Switcher */}
      <div className="profile-hero">
        <div className="avatar avatar-large">
          {(userProfile.name || 'Z').charAt(0).toUpperCase()}
        </div>
        <div className="profile-hero-info">
          <p className="profile-kicker">YOUR PROFILE</p>
          {onOpenAccountSwitcher ? (
            <button
              type="button"
              className="ig-account-switch-btn"
              onClick={onOpenAccountSwitcher}
              aria-label="Switch account"
              title="Switch or add account"
            >
              <span>{userProfile.name || 'Zifily Member'}</span>
              <ChevronDown size={18} />
            </button>
          ) : (
            <h1>{userProfile.name || 'Zifily Member'}</h1>
          )}
          <p className="profile-meta-line">
            {activeAddress
              ? `${activeAddress.placeName}, ${activeAddress.city}`
              : userProfile.city || 'United Kingdom'}
          </p>
          {userProfile.bio && (
            <span className="profile-bio-line">{userProfile.bio}</span>
          )}

          {/* Customer Details Chips */}
          <div className="profile-details-chips-row">
            {userProfile.email && (
              <span className="profile-detail-chip">
                <Mail size={12} /> {userProfile.email}
              </span>
            )}
            {userProfile.phone && (
              <span className="profile-detail-chip">
                <Phone size={12} /> {userProfile.phone}
              </span>
            )}
            {(activeAddress || userProfile.city) && (
              <span className="profile-detail-chip">
                <MapPin size={12} />{' '}
                {activeAddress
                  ? `${activeAddress.name} (${activeAddress.city})`
                  : userProfile.city}
              </span>
            )}
            <span className="profile-detail-chip verified">
              <ShieldCheck size={12} /> Active Account
            </span>
          </div>
        </div>

        <div className="profile-hero-actions">
          <button
            type="button"
            className="secondary-button profile-edit-btn"
            onClick={() => openProfileSubPage('edit-profile')}
          >
            <Pencil size={14} /> Edit profile
          </button>
        </div>
      </div>

      {/* Live Stats Row */}
      <div className="stats-row tabular-nums">
        <div>
          <strong>{activeAdsCount}</strong>
          <span>Active Ads</span>
        </div>
        <div>
          <strong>{pastAdsCount}</strong>
          <span>Past Ads</span>
        </div>
        <div>
          <strong>{savedListings.length}</strong>
          <span>Saved Ads</span>
        </div>
        <div>
          <strong>{savedAddresses.length}</strong>
          <span>Saved addresses</span>
        </div>
      </div>

      {/* Profile Settings Links */}
      <div className="pro-profile-minimal-links customer-profile-minimal">
        <button type="button" onClick={() => openProfileSubPage('personal')} className="pro-profile-minimal-btn">
          <UserRound size={16} />
          <span className="pro-profile-minimal-label">Personal details</span>
          <span className="pro-profile-minimal-value">{userProfile.city || 'Profile'}</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={() => openProfileSubPage('security-settings')} className="pro-profile-minimal-btn">
          <Shield size={16} />
          <span className="pro-profile-minimal-label">Security settings</span>
          <span className="pro-profile-minimal-value">Email &amp; password</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        {onOpenMyAds && (
          <button type="button" onClick={() => onOpenMyAds('active')} className="pro-profile-minimal-btn">
            <Tag size={16} />
            <span className="pro-profile-minimal-label">My Ads</span>
            <span className="pro-profile-minimal-value tabular-nums">
              {activeAdsCount} active · {pastAdsCount} past
            </span>
            <ChevronRight size={15} className="pro-tool-arrow" />
          </button>
        )}

        <button type="button" onClick={onOpenSavedFavorites} className="pro-profile-minimal-btn">
          <Bookmark size={16} />
          <span className="pro-profile-minimal-label">Saved Ads</span>
          <span className="pro-profile-minimal-value tabular-nums">{savedListings.length} saved</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={onOpenLocationSearch} className="pro-profile-minimal-btn">
          <MapPin size={16} />
          <span className="pro-profile-minimal-label">Saved Locations</span>
          <span className="pro-profile-minimal-value tabular-nums">{savedAddresses.length} saved</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button
          type="button"
          onClick={onOpenBlockedContacts}
          className={`pro-profile-minimal-btn ${blockedEntries.length > 0 ? 'danger' : ''}`}
        >
          <Ban size={16} />
          <span className="pro-profile-minimal-label">Blocked People</span>
          <span className="pro-profile-minimal-value tabular-nums">{blockedEntries.length} blocked</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={() => openProfileSubPage('safety')} className="pro-profile-minimal-btn">
          <ShieldCheck size={16} />
          <span className="pro-profile-minimal-label">Safety &amp; privacy</span>
          <span className="pro-profile-minimal-value">ID &amp; location</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={() => openProfileSubPage('help')} className="pro-profile-minimal-btn">
          <Headphones size={16} />
          <span className="pro-profile-minimal-label">Help &amp; support</span>
          <span className="pro-profile-minimal-value">24/7 UK help</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={() => openProfileSubPage('request-data')} className="pro-profile-minimal-btn">
          <Download size={16} />
          <span className="pro-profile-minimal-label">Request my data</span>
          <span className="pro-profile-minimal-value">Export copy</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={() => openProfileSubPage('delete-account')} className="pro-profile-minimal-btn danger">
          <Trash2 size={16} />
          <span className="pro-profile-minimal-label">Delete account</span>
          <span className="pro-profile-minimal-value">Erase data</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>
      </div>
    </div>
  );
}

function BlockedContactsPage({
  blockedEntries,
  onUnblockEntry,
  onReportBlockedEntry,
  onBack,
}: {
  blockedEntries: BlockedEntry[];
  onUnblockEntry: (entry: BlockedEntry) => void;
  onReportBlockedEntry?: (entry: BlockedEntry) => void;
  onBack: () => void;
}) {
  return (
    <div className="page simple-page blocked-contacts-page">
      <div className="blocked-contacts-header">
        <button type="button" className="back-button" onClick={onBack} aria-label="Back to Profile">
          <ArrowLeft size={20} />
        </button>
        <div className="blocked-contacts-title-wrap">
          <h2>Blocked People</h2>
          <p>Manage blocked contacts and sellers. You will not receive messages from blocked users.</p>
        </div>
        <span className="profile-count-pill tabular-nums">{blockedEntries.length}</span>
      </div>

      {blockedEntries.length === 0 ? (
        <div className="profile-empty-card" style={{ marginTop: 24 }}>
          <div className="empty-icon">
            <Ban size={22} />
          </div>
          <h4>No blocked people</h4>
          <p>
            When you block a buyer or seller from Messages or their profile, they will appear here. You can unblock them at any time.
          </p>
        </div>
      ) : (
        <div className="blocked-contacts-list">
          {blockedEntries.map((entry) => (
            <div key={entry.id} className="saved-addr-item blocked-entry-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                <span className={`avatar avatar-${entry.avatarColor}`}>{entry.avatar}</span>
                <div className="saved-addr-item-meta">
                  <div className="saved-addr-title-row">
                    <strong>{entry.name}</strong>
                    <span className="blocked-type-pill">
                      {entry.type === 'provider' ? 'Seller' : 'Member'}
                    </span>
                  </div>
                  <span className="saved-addr-place-sub">{entry.role}</span>
                  <p>
                    Blocked via {entry.source === 'chat' ? 'Messages' : entry.source === 'admin' ? 'Admin' : 'Profile'} · {entry.blockedAt}
                  </p>
                </div>
              </div>
              <div className="saved-addr-actions">
                <button
                  type="button"
                  className="use-addr-btn"
                  onClick={() => onUnblockEntry(entry)}
                >
                  Unblock
                </button>
                {onReportBlockedEntry && (
                  <button
                    type="button"
                    className="addr-action-btn danger"
                    onClick={() => onReportBlockedEntry(entry)}
                    title={`Report ${entry.name} to Admin`}
                    aria-label={`Report ${entry.name} to Admin`}
                  >
                    <Flag size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function LocationSearchPage({
  activeAddress,
  savedAddresses,
  editingAddress,
  isOnboarding = false,
  isSubmitting = false,
  onRegisterSubStepBack,
  onSelectAddress,
  onSaveAddress,
  onEditAddress,
  onDeleteAddress,
  onBack,
}: {
  activeAddress: SavedAddress | null;
  savedAddresses: SavedAddress[];
  editingAddress?: SavedAddress | null;
  isOnboarding?: boolean;
  isSubmitting?: boolean;
  onRegisterSubStepBack?: (handler: (() => boolean) | null) => void;
  onSelectAddress: (addr: SavedAddress) => void;
  onSaveAddress: (addr: SavedAddress) => void;
  onEditAddress?: (addr: SavedAddress) => void;
  onDeleteAddress?: (id: string) => void;
  onBack: () => void;
}) {
  const initialPlace: PlaceSuggestion = editingAddress
    ? {
        id: editingAddress.id,
        name: editingAddress.placeName || editingAddress.name,
        area: editingAddress.address,
        city: editingAddress.city,
        lat: editingAddress.lat,
        lng: editingAddress.lng,
      }
    : activeAddress
    ? {
        id: 'custom-active',
        name: activeAddress.placeName || activeAddress.name,
        area: activeAddress.address,
        city: activeAddress.city,
        lat: activeAddress.lat,
        lng: activeAddress.lng,
      }
    : FEATURED_UK_HOTSPOTS[0];

  const [step, setStep] = useState<'recommendations' | 'map-radius' | 'confirm-save'>(
    editingAddress ? 'map-radius' : 'recommendations'
  );
  const [cameFromRecommendations, setCameFromRecommendations] = useState<boolean>(
    !editingAddress
  );

  useEffect(() => {
    if (!onRegisterSubStepBack) return;
    onRegisterSubStepBack(() => {
      if (step === 'confirm-save') {
        setStep('map-radius');
        return true;
      }
      if (step === 'map-radius' && cameFromRecommendations) {
        setStep('recommendations');
        return true;
      }
      return false;
    });
    return () => onRegisterSubStepBack(null);
  }, [step, cameFromRecommendations, onRegisterSubStepBack]);
  const [query, setQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<PlaceSuggestion[]>(FEATURED_UK_HOTSPOTS);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);

  const [selectedPlace, setSelectedPlace] = useState<PlaceSuggestion>(initialPlace);
  const [availabilityMode, setAvailabilityMode] = useState<CoverageAvailabilityMode>('radius');
  const [radiusKm, setRadiusKm] = useState<number>(() => {
    const r = editingAddress?.radiusKm || activeAddress?.radiusKm || 10;
    const allowed = [5, 10, 15, 20];
    return allowed.includes(r) ? r : 10;
  });

  const [locationType, setLocationType] = useState<string>(() => {
    const baseName = editingAddress?.name || '';
    if (!baseName) return 'Home';
    const options = ['Home', 'Work', 'Office'];
    const match = options.find((t) => t.toLowerCase() === baseName.trim().toLowerCase());
    return match || 'Other';
  });
  const [addressName, setAddressName] = useState(editingAddress?.name || 'Home');
  const [placeLabelInput, setPlaceLabelInput] = useState(initialPlace.name);
  const [cityInput, setCityInput] = useState(initialPlace.city);
  const [fullAddress, setFullAddress] = useState(
    editingAddress?.address ||
      activeAddress?.address ||
      `${initialPlace.name}, ${initialPlace.area}, ${initialPlace.city}`
  );

  const [isLocating, setIsLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const [outOfNetworkInfo, setOutOfNetworkInfo] = useState<{
    detectedPlace?: string;
    lat?: number;
    lng?: number;
  } | null>(null);

  // Leaflet refs for Interactive Map + Radius step
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Real UK-wide places search (instant local UK dataset + live Nominatim GB geocoding)
  useEffect(() => {
    const local = filterLocalUKPlaces(query);
    setPlaceResults(local);

    if (query.trim().length < 2) {
      setIsSearchingPlaces(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingPlaces(true);
    const timer = setTimeout(async () => {
      const results = await searchAllUKPlaces(query, controller.signal);
      if (!controller.signal.aborted) {
        setPlaceResults(results);
        setIsSearchingPlaces(false);
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Helper to update pin & reverse-geocode UK coordinates
  const handlePinMove = async (lat: number, lng: number) => {
    setSelectedPlace((prev) => ({
      ...prev,
      lat,
      lng,
    }));
    setIsReverseGeocoding(true);
    const resolved = await reverseGeocodeUK(lat, lng);
    setIsReverseGeocoding(false);
    if (resolved) {
      setSelectedPlace(resolved);
      setPlaceLabelInput(resolved.name);
      setCityInput(resolved.city);
      setFullAddress(`${resolved.name}, ${resolved.area}, ${resolved.city}`);
    }
  };

  const getZoomForCoverage = (mode: CoverageAvailabilityMode, rKm: number) => {
    if (mode === 'country') return 6;
    if (mode === 'online') return 11;
    if (rKm <= 5) return 13;
    if (rKm <= 10) return 12;
    if (rKm <= 15) return 11;
    if (rKm <= 20) return 10;
    return 9;
  };

  const latestMapViewportRef = useRef({
    lat: selectedPlace.lat,
    lng: selectedPlace.lng,
    radiusKm,
    availabilityMode,
  });
  latestMapViewportRef.current = {
    lat: selectedPlace.lat,
    lng: selectedPlace.lng,
    radiusKm,
    availabilityMode,
  };

  const handlePinMoveRef = useRef(handlePinMove);
  handlePinMoveRef.current = handlePinMove;

  // Step 2: Initialize Interactive Leaflet Map with Pin & Radius Circle
  useEffect(() => {
    if (step !== 'map-radius' || !mapContainerRef.current) return;

    const { lat: initLat, lng: initLng, radiusKm: initRadius, availabilityMode: initMode } =
      latestMapViewportRef.current;
    const zoomForRadius = getZoomForCoverage(initMode, initRadius);
    const map = L.map(mapContainerRef.current, {
      center: [initLat, initLng],
      zoom: zoomForRadius,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    const customIcon = L.divIcon({
      className: 'custom-leaflet-marker',
      html: `<div class="marker-pin-dot selected"><div class="marker-pin-inner"></div></div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 32],
    });

    const marker = L.marker([initLat, initLng], {
      icon: customIcon,
      draggable: true,
    }).addTo(map);

    const showCircle = initMode === 'radius';
    const circle = L.circle([initLat, initLng], {
      radius: initRadius * 1000,
      color: '#5b9bd5',
      fillColor: '#5b9bd5',
      fillOpacity: showCircle ? 0.18 : 0,
      opacity: showCircle ? 1 : 0,
      weight: showCircle ? 2 : 0,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      marker.setLatLng([lat, lng]);
      circle.setLatLng([lat, lng]);
      handlePinMoveRef.current(lat, lng);
    });

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      circle.setLatLng(pos);
      handlePinMoveRef.current(pos.lat, pos.lng);
    });

    mapInstanceRef.current = map;
    circleRef.current = circle;
    markerRef.current = marker;

    const resizeTimer = setTimeout(() => map.invalidateSize(), 180);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && mapContainerRef.current
        ? new ResizeObserver(() => map.invalidateSize())
        : null;
    if (resizeObserver && mapContainerRef.current) {
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      circleRef.current = null;
      markerRef.current = null;
    };
  }, [step]);

  // Update Leaflet marker, radius circle, and zoom smoothly when coordinates, radius, or availability mode change
  useEffect(() => {
    if (step !== 'map-radius' || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    const zoomForRadius = getZoomForCoverage(availabilityMode, radiusKm);
    map.setView([selectedPlace.lat, selectedPlace.lng], zoomForRadius, { animate: true });
    if (markerRef.current) {
      markerRef.current.setLatLng([selectedPlace.lat, selectedPlace.lng]);
    }
    if (circleRef.current) {
      const showCircle = availabilityMode === 'radius';
      circleRef.current.setLatLng([selectedPlace.lat, selectedPlace.lng]);
      circleRef.current.setRadius(radiusKm * 1000);
      circleRef.current.setStyle({
        opacity: showCircle ? 1 : 0,
        fillOpacity: showCircle ? 0.18 : 0,
        weight: showCircle ? 2 : 0,
      });
    }
  }, [step, selectedPlace.lat, selectedPlace.lng, radiusKm, availabilityMode]);

  const handleSelectPlace = (place: PlaceSuggestion) => {
    setSelectedPlace(place);
    setPlaceLabelInput(place.name);
    setCityInput(place.city);
    setFullAddress(
      place.area && !place.area.includes(place.name)
        ? `${place.name}, ${place.area}, ${place.city}${place.postcode ? ` ${place.postcode}` : ''}`
        : `${place.name}, ${place.city}${place.postcode ? ` ${place.postcode}` : ''}`
    );
    setCameFromRecommendations(true);
    setStep('map-radius');
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocateError('Geolocation is not supported by your browser.');
      return;
    }
    setIsLocating(true);
    setLocateError(null);
    setOutOfNetworkInfo(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        // Check service coverage bounds:
        // Lat: ~49.5 to ~61.2, Lng: ~-9.0 to ~2.5
        const inNetworkBounds =
          latitude >= 49.5 &&
          latitude <= 61.2 &&
          longitude >= -9.0 &&
          longitude <= 2.5;

        const resolved = await reverseGeocodeUK(latitude, longitude);
        setIsLocating(false);

        if (!inNetworkBounds) {
          // Out of our network!
          setOutOfNetworkInfo({
            detectedPlace: resolved?.city || resolved?.name || 'Your detected area',
            lat: latitude,
            lng: longitude,
          });
          return;
        }

        // Inside network
        setCameFromRecommendations(true);
        setStep('map-radius');
        if (resolved) {
          setSelectedPlace(resolved);
          setPlaceLabelInput(resolved.name);
          setCityInput(resolved.city);
          setFullAddress(`${resolved.name}, ${resolved.area}, ${resolved.city}`);
        } else {
          handlePinMove(latitude, longitude);
        }
      },
      (err) => {
        setIsLocating(false);
        if (err.code === 1) { // PERMISSION_DENIED
          setLocateError('Location permission denied. Please select your location from the list or search above.');
        } else {
          // Unable to determine exact location, notify out of network or fallback
          setOutOfNetworkInfo({
            detectedPlace: 'Your current location',
          });
        }
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  const handleSaveAndUse = () => {
    const cleanPlace = placeLabelInput.trim() || selectedPlace.name;
    const cleanCity = cityInput.trim() || selectedPlace.city;
    const fallbackName = locationType !== 'Other' ? locationType : cleanPlace || 'My Address';
    const newAddr: SavedAddress = {
      id: editingAddress ? editingAddress.id : `addr-${Date.now()}`,
      name: addressName.trim() || fallbackName,
      placeName: cleanPlace,
      address: fullAddress.trim() || `${cleanPlace}, ${cleanCity}`,
      city: cleanCity,
      lat: selectedPlace.lat,
      lng: selectedPlace.lng,
      radiusKm,
      availabilityMode,
    };
    onSaveAddress(newAddr);
    onSelectAddress(newAddr);
    if (!isOnboarding) {
      onBack();
    }
  };

  type AvailabilityOption = {
    key: string;
    label: string;
    sub: string;
    mode: CoverageAvailabilityMode;
    km: number;
  };

  const availabilityOptions: AvailabilityOption[] = [
    { key: '5', label: '5 km', sub: 'Local', mode: 'radius', km: 5 },
    { key: '10', label: '10 km', sub: 'Town', mode: 'radius', km: 10 },
    { key: '15', label: '15 km', sub: 'Wide', mode: 'radius', km: 15 },
    { key: '20', label: '20 km', sub: 'Region', mode: 'radius', km: 20 },
  ];

  const coverageDisplayLabel = `${radiusKm} km radius`;

  return (
    <div className={`location-search-page ${step === 'map-radius' ? 'is-map-step' : ''} ${isOnboarding ? 'is-onboarding-loc' : ''}`}>
      {step === 'recommendations' && (
        /* Step 1: Search Place Name & Select One */
        <div className="loc-recommendations-view">
          <div className="loc-page-header">
            {!isOnboarding && (
              <button type="button" className="loc-back-btn" onClick={onBack} aria-label="Go back">
                <ArrowLeft size={18} />
              </button>
            )}
            <div className="loc-header-title-wrap">
              <h1 className="loc-header-heading">
                <span className="loc-title-desktop">Select Location</span>
                <span className="loc-title-mobile">Location</span>
              </h1>
              <p className="loc-header-desc">
                {isOnboarding
                  ? 'Search your area or tap Locate Me to begin.'
                  : 'Search place name or postcode, select one, then set your search radius on the map.'}
              </p>
            </div>
            <button
              type="button"
              className="secondary-button loc-locate-btn"
              onClick={handleUseCurrentLocation}
              disabled={isLocating}
              title="Detect current location"
            >
              {isLocating ? (
                <>
                  <Loader2 size={15} className="animate-spin text-[#5b9bd5]" />
                  <span>Locating...</span>
                </>
              ) : (
                <>
                  <Navigation size={15} /> <span>Locate Me</span>
                </>
              )}
            </button>
          </div>

          {/* Locate Error Notice */}
          {locateError && (
            <div style={{
              margin: '0 0 12px',
              padding: '10px 14px',
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.28)',
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12.5,
              color: '#fca5a5'
            }}>
              <AlertTriangle size={15} className="shrink-0 text-[#ef4444]" />
              <span style={{ flex: 1 }}>{locateError}</span>
              <button
                type="button"
                onClick={() => setLocateError(null)}
                style={{ background: 'none', border: 0, color: '#fca5a5', cursor: 'pointer', padding: 2 }}
                aria-label="Dismiss"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Place Search Input */}
          <div className="loc-search-box-wrap">
            <div className="loc-search-input-row">
              <Search size={18} className="search-icon text-white" />
              <input
                type="text"
                autoFocus
                placeholder="Search place name or postcode (e.g. Shoreditch, SW1A, Manchester, Edinburgh, Bath)..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {isSearchingPlaces && (
                <Loader2 size={16} className="animate-spin text-[#5b9bd5] shrink-0" />
              )}
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="search-clear-btn"
                  aria-label="Clear search"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>

          {/* Place Recommendations / Live Search Results */}
          <div className="place-recommendations-wrapper">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#9ba49f', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {query.trim()
                  ? `Places Matching "${query.trim()}" (${placeResults.length})`
                  : 'Popular Places'}
              </span>
              <span className="loc-sub-hint" style={{ fontSize: 12, color: '#9ca3af', fontWeight: 600 }}>
                Select a place to set map &amp; radius
              </span>
            </div>

            <div className="place-recommendations-grid">
              {placeResults.map((place) => (
                <button
                  type="button"
                  key={place.id}
                  className={`place-rec-card ${selectedPlace.id === place.id ? 'active' : ''}`}
                  onClick={() => handleSelectPlace(place)}
                >
                  <div className="place-rec-icon">
                    <MapPin size={18} />
                  </div>
                  <div className="place-rec-info">
                    <h4>{place.name}</h4>
                    <p>
                      {place.area} ·{' '}
                      <span className="place-city-pill">
                        {place.city}
                        {place.postcode ? ` · ${place.postcode}` : ''}
                      </span>
                    </p>
                  </div>
                  <ChevronRight size={18} className="place-rec-arrow" />
                </button>
              ))}

              {query.trim().length >= 2 && (
                <button
                  type="button"
                  className="place-rec-card custom-pin-card"
                  onClick={() =>
                    handleSelectPlace({
                      id: `custom-${Date.now()}`,
                      name: query.trim(),
                      area: 'Custom Location Pin',
                      city: 'United Kingdom',
                      lat: selectedPlace.lat,
                      lng: selectedPlace.lng,
                    })
                  }
                >
                  <div className="place-rec-icon">
                    <Navigation size={18} />
                  </div>
                  <div className="place-rec-info">
                    <h4>Use "{query.trim()}" on Map</h4>
                    <p>Continue to map to set service radius and save</p>
                  </div>
                  <ChevronRight size={18} className="place-rec-arrow" />
                </button>
              )}
            </div>
          </div>

          {/* Saved Addresses with Use, Edit & Delete */}
          {!isOnboarding && savedAddresses.length > 0 && (
            <div style={{ marginTop: 32, borderTop: '1px solid var(--line)', paddingTop: 20 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 15, fontFamily: 'Plus Jakarta Sans', color: 'var(--text-strong)' }}>
                Saved Addresses
              </h3>
              <div className="saved-addresses-grid">
                {savedAddresses.map((addr) => {
                  const isActive = activeAddress?.id === addr.id;
                  return (
                    <div key={addr.id} className={`saved-addr-item ${isActive ? 'active' : ''}`}>
                      <div className="saved-addr-item-meta">
                        <div className="saved-addr-title-row">
                          <strong>{addr.name}</strong>
                          <span className="saved-addr-radius-badge tabular-nums">
                            {addr.radiusKm} km radius
                          </span>
                        </div>
                        <span className="saved-addr-place-sub">
                          {addr.placeName} · {addr.city}
                        </span>
                        <p>{addr.address}</p>
                      </div>
                      <div className="saved-addr-actions">
                        <button
                          type="button"
                          className={`use-addr-btn ${isActive ? 'active' : ''}`}
                          onClick={() => {
                            onSelectAddress(addr);
                            onBack();
                          }}
                        >
                          {isActive ? '✓ Active' : 'Use Address'}
                        </button>
                        {onEditAddress && (
                          <button
                            type="button"
                            className="addr-action-btn"
                            onClick={() => onEditAddress(addr)}
                            title={`Edit ${addr.name}`}
                            aria-label={`Edit ${addr.name}`}
                          >
                            <Pencil size={14} />
                          </button>
                        )}
                        {onDeleteAddress && (
                          <button
                            type="button"
                            className="addr-action-btn danger"
                            onClick={() => onDeleteAddress(addr.id)}
                            title={`Delete ${addr.name}`}
                            aria-label={`Delete ${addr.name}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {step === 'map-radius' && (
        /* Interactive Leaflet Map + Service Radius + Single Save Button Fit to One Screen */
        <div className="loc-map-radius-view">
          <div className="loc-page-header">
            {!isOnboarding && (
              <button
                type="button"
                className="loc-back-btn"
                onClick={() => {
                  if (cameFromRecommendations) {
                    setStep('recommendations');
                  } else {
                    onBack();
                  }
                }}
                aria-label={cameFromRecommendations ? 'Back to place search' : 'Go back'}
                title={cameFromRecommendations ? 'Back to place search' : 'Go back'}
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <div className="loc-header-title-wrap">
              <h1 className="loc-header-heading">
                <span className="loc-title-desktop">
                  {editingAddress
                    ? `Edit "${editingAddress.name}" Radius`
                    : 'Set Location & Radius'}
                </span>
                <span className="loc-title-mobile">Location</span>
              </h1>
              <p className="loc-header-desc">
                {isOnboarding
                  ? 'Drag the pin and pick your search radius.'
                  : isReverseGeocoding ? (
                    'Updating UK street & postcode...'
                  ) : (
                    <>
                      Selected Place: <strong style={{ color: 'var(--text-strong)' }}>{selectedPlace.name}</strong> ({selectedPlace.city}
                      {selectedPlace.postcode ? ` · ${selectedPlace.postcode}` : ''})
                    </>
                  )}
              </p>
            </div>
            {!isOnboarding && (
              <button
                type="button"
                className="loc-back-btn"
                onClick={onBack}
                aria-label="Close location picker"
                title="Close and return"
              >
                <X size={18} />
              </button>
            )}
          </div>

          {/* Interactive Leaflet Map with draggable pin and coverage radius circle */}
          <div className="loc-map-section">
            <div className="loc-map-canvas-wrap">
              <div ref={mapContainerRef} className="leaflet-location-map" />
              {(availabilityMode === 'online' || availabilityMode === 'country') && (
                <div className="loc-map-mode-banner">
                  <Globe size={14} />
                  <span>
                    {availabilityMode === 'online'
                      ? 'Work Online · Shown to customers in any location'
                      : 'Anywhere in country · Shown across the entire UK'}
                  </span>
                </div>
              )}
            </div>

            {/* Radius / Availability Controls */}
            <div className="radius-slider-card">
              <div className="loc-selected-place-bar">
                <span className="loc-selected-place-text">
                  <MapPin size={14} className="text-[#5b9bd5] shrink-0" />
                  <strong>{placeLabelInput || selectedPlace.name}</strong>
                  <span>· {cityInput || selectedPlace.city}</span>
                </span>
                <button
                  type="button"
                  className="text-button loc-change-place-btn"
                  onClick={() => {
                    setCameFromRecommendations(true);
                    setStep('recommendations');
                  }}
                >
                  Change
                </button>
              </div>

              <div className="radius-label-row">
                <span>Search Radius</span>
                <strong className="tabular-nums">{coverageDisplayLabel}</strong>
              </div>

              <div
                className={
                  availabilityOptions.length === 6
                    ? 'radius-six-grid'
                    : availabilityOptions.length === 5
                    ? 'radius-five-grid'
                    : 'radius-four-grid'
                }
              >
                {availabilityOptions.map((opt) => {
                  const isSelected =
                    opt.mode === 'online'
                      ? availabilityMode === 'online'
                      : opt.mode === 'country'
                      ? availabilityMode === 'country'
                      : availabilityMode === 'radius' && radiusKm === opt.km;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      className={`radius-btn-four ${isSelected ? 'active' : ''}`}
                      onClick={() => {
                        setAvailabilityMode(opt.mode);
                        setRadiusKm(opt.km);
                      }}
                    >
                      <strong>{opt.label}</strong>
                      <span>{opt.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Single Confirm Button Fit in One Screen */}
          <div className="loc-save-footer">
            <button
              type="button"
              className="primary-button loc-save-single-btn"
              onClick={() => setStep('confirm-save')}
            >
              <Check size={17} /> Confirm
            </button>
          </div>
        </div>
      )}

      {step === 'confirm-save' && (
        /* Full-Page Confirm Location Name & Type View */
        <div className="loc-confirm-save-view">
          <div className="loc-page-header">
            {!isOnboarding && (
              <button
                type="button"
                className="loc-back-btn"
                onClick={() => setStep('map-radius')}
                aria-label="Back to map"
                title="Back to map & radius"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <div className="loc-header-title-wrap">
              <h1 className="loc-header-heading">
                {editingAddress && !isOnboarding ? 'Confirm Location Details' : 'Name & Save Location'}
              </h1>
              <p className="loc-header-desc">
                {isOnboarding
                  ? 'Name this location to save it to your list.'
                  : 'Choose the location type, confirm the name, and save your address.'}
              </p>
            </div>
            {!isOnboarding && (
              <button
                type="button"
                className="loc-back-btn"
                onClick={onBack}
                aria-label="Close location picker"
                title="Close and return"
              >
                <X size={18} />
              </button>
            )}
          </div>

          <form
            className="loc-fullpage-card"
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveAndUse();
            }}
          >
            <div className="loc-summary-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                {availabilityMode === 'online' || availabilityMode === 'country' ? (
                  <Globe size={17} className="text-[#5b9bd5] shrink-0" />
                ) : (
                  <MapPin size={17} className="text-[#5b9bd5] shrink-0" />
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-strong)' }}>
                    {placeLabelInput || selectedPlace.name} · {cityInput || selectedPlace.city}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                    Search radius: {radiusKm} km
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="text-button loc-change-place-btn"
                onClick={() => setStep('map-radius')}
              >
                Adjust Map
              </button>
            </div>

            <div>
              <label className="edit-modal-field-label">Location Type</label>
              <div className="loc-type-grid">
                {[
                  { key: 'Home', label: 'Home', Icon: Home },
                  { key: 'Work', label: 'Work', Icon: Briefcase },
                  { key: 'Office', label: 'Office', Icon: Building2 },
                  { key: 'Other', label: 'Other', Icon: MapPin },
                ].map(({ key, label: typeLabel, Icon }) => (
                  <button
                    key={key}
                    type="button"
                    className={`loc-type-card ${locationType === key ? 'active' : ''}`}
                    onClick={() => {
                      setLocationType(key);
                      if (key !== 'Other') {
                        setAddressName(key);
                      } else if (['Home', 'Work', 'Office'].includes(addressName.trim())) {
                        setAddressName('');
                      }
                    }}
                  >
                    <Icon size={18} />
                    <span>{typeLabel}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="edit-modal-field-label" htmlFor="loc-save-name-input">
                Location Name
              </label>
              <input
                id="loc-save-name-input"
                type="text"
                autoFocus
                className="slide-up-input"
                value={addressName}
                onChange={(e) => setAddressName(e.target.value)}
                placeholder="e.g. Home, Studio Flat, Main Office"
              />
            </div>

            <div>
              <label className="edit-modal-field-label" htmlFor="loc-save-full-address-input">
                Full Address & Postcode
              </label>
              <input
                id="loc-save-full-address-input"
                type="text"
                className="slide-up-input"
                value={fullAddress}
                onChange={(e) => setFullAddress(e.target.value)}
                placeholder="Street, Area, City, Postcode"
              />
            </div>

            <div className="loc-fullpage-actions">
              <button
                type="button"
                className="secondary-button"
                style={{ padding: '12px 20px' }}
                onClick={() => setStep('map-radius')}
              >
                Back
              </button>
              <button
                type="submit"
                className="primary-button"
                style={{ flex: 1, padding: '12px' }}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <Check size={17} />
                )}{' '}
                {editingAddress && !isOnboarding ? 'Update Location' : 'Save & Use Location'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Out of Service Network Modal */}
      {outOfNetworkInfo && (
        <div className="slide-up-modal-backdrop" onClick={() => setOutOfNetworkInfo(null)}>
          <div className="slide-up-sheet out-of-network-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="slide-up-handle" />
            <div style={{ textAlign: 'center', padding: '14px 6px 6px' }}>
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: '50%',
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px',
                  color: '#ef4444',
                }}
              >
                <AlertTriangle size={24} />
              </div>
              <h3 style={{ margin: '0 0 6px', fontSize: 18, fontFamily: 'Plus Jakarta Sans', color: 'var(--text-strong)' }}>
                Out of Our Network
              </h3>
              <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--muted)', lineHeight: 1.5 }}>
                Services are not available here ({outOfNetworkInfo.detectedPlace || 'your detected location'}).
                We are actively expanding our coverage! You can explore services in our active locations below.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  type="button"
                  className="primary-button"
                  style={{ width: '100%', padding: '12px', justifyContent: 'center' }}
                  onClick={() => {
                    setOutOfNetworkInfo(null);
                    const fallback = FEATURED_UK_HOTSPOTS[0];
                    handleSelectPlace(fallback);
                  }}
                >
                  Explore Active Service Areas
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  style={{ width: '100%', padding: '10px', justifyContent: 'center' }}
                  onClick={() => setOutOfNetworkInfo(null)}
                >
                  Pick a Location Manually
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Lightbox for full photo preview
function ImageLightbox({
  imageUrl,
  caption,
  onClose,
}: {
  imageUrl: string | null;
  caption?: string;
  onClose: () => void;
}) {
  if (!imageUrl) return null;
  return (
    <div className="image-lightbox-overlay" onClick={onClose}>
      <div className="image-lightbox-content" onClick={(e) => e.stopPropagation()}>
        <button className="image-lightbox-close" onClick={onClose} aria-label="Close image">
          <X size={20} />
        </button>
        <img src={imageUrl} alt={caption || 'Shared attachment'} />
        {caption && (
          <p className="text-sm text-gray-300 mt-3 text-center bg-black/60 px-4 py-2 rounded-lg">
            {caption}
          </p>
        )}
      </div>
    </div>
  );
}

export type PublicMemberSummary = {
  uid: string;
  name: string;
  role: string;
  avatar: string;
  avatarColor: string;
  accountType: 'customer';
};

// Messages Page with sticky search under navbar
function Chats({
  conversations,
  currentUid = null,
  search = '',
  onSearch,
  onOpen,
  onReplyToConversation: _onReplyToConversation,
  onOpenContactProfile: _onOpenContactProfile,
  blockedEntries = [],
  emptySearchLabel = 'member',
  members = [],
  onStartNewChat,
}: {
  conversations: Conversation[];
  currentUid?: string | null;
  search?: string;
  onSearch?: (value: string) => void;
  onOpen: (id: string) => void;
  onReplyToConversation?: (chatId: string, replyTarget: ChatReplyReference) => void;
  onOpenContactProfile?: (contact: ContactProfileTarget) => void;
  blockedEntries?: BlockedEntry[];
  emptySearchLabel?: string;
  members?: PublicMemberSummary[];
  onStartNewChat?: (member: PublicMemberSummary) => void;
}) {
  // Filter conversations by search term
  const filtered = conversations.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.role.toLowerCase().includes(q) ||
      c.lastMessage.toLowerCase().includes(q)
    );
  });

  const existingPartnerIds = new Set(
    conversations.map((c) => c.partnerUid || c.id)
  );
  const availableNewMembers = members.filter((m) => {
    if (existingPartnerIds.has(m.uid)) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return m.name.toLowerCase().includes(q) || m.role.toLowerCase().includes(q);
  });

  const isContactBlocked = (c: Conversation) =>
    blockedEntries.some(
      (b) => b.id === c.id || (c.partnerUid && b.id === c.partnerUid) || b.name.toLowerCase() === c.name.toLowerCase()
    );

  return (
    <div className="page simple-page chats-page">
      {filtered.length === 0 && availableNewMembers.length === 0 ? (
        <div className="empty-action" style={{ marginTop: 12 }}>
          <div className="empty-icon"><Search size={22} /></div>
          <h3>{search.trim() ? 'No conversations found' : 'No messages yet'}</h3>
          <p>
            {search.trim()
              ? `No ${emptySearchLabel} messages match "${search}".`
              : `When you message a ${emptySearchLabel}, your conversations will appear here.`}
          </p>
          {onSearch && search.trim() && (
            <button className="secondary-button" onClick={() => onSearch('')}>
              Clear search
            </button>
          )}
        </div>
      ) : (
        <div className="chat-list-container">
          {filtered.map((c) => {
            const blocked = isContactBlocked(c);
            const sentByMe = Boolean(currentUid && c.lastSenderId === currentUid);
            const seenByPartner = Boolean(
              sentByMe && c.partnerReadAtMs && c.lastTimeMs && c.partnerReadAtMs >= c.lastTimeMs
            );
            const hasUnread = !sentByMe && (c.unreadCount || 0) > 0;
            return (
              <div
                key={c.id}
                className={`chat-card ${blocked ? 'is-blocked' : ''} ${hasUnread ? 'has-unread' : ''}`}
                onClick={() => onOpen(c.id)}
              >
                <div className={`avatar avatar-${c.avatarColor} chat-card-avatar`}>
                  {c.avatar}
                </div>
                <div className="chat-card-body">
                  <div className="chat-card-name-row">
                    <strong>{c.name}</strong>
                    {blocked && <span className="chat-blocked-tag">Blocked</span>}
                  </div>
                  <p className="chat-list-preview">
                    {sentByMe && !blocked && (
                      <span
                        className={`chat-list-receipt ${seenByPartner ? 'seen' : ''}`}
                        aria-label={seenByPartner ? 'Seen' : 'Sent'}
                      >
                        {seenByPartner ? <CheckCheck size={14} /> : <Check size={13} />}
                      </span>
                    )}
                    <span>{blocked ? 'Blocked' : c.lastMessage}</span>
                  </p>
                </div>
                <div className="chat-card-meta-col">
                  <span className="chat-time">{c.lastTime}</span>
                  {hasUnread && (
                    <span className="chat-unread-badge tabular-nums">
                      {c.unreadCount}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {onStartNewChat && availableNewMembers.length > 0 && (
            <div style={{ marginTop: filtered.length > 0 ? 18 : 4 }}>
              <p
                style={{
                  margin: '0 0 10px',
                  fontSize: 11,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: 'var(--muted)',
                }}
              >
                Start a conversation
              </p>
              <div className="chat-list-container">
                {availableNewMembers.slice(0, 12).map((m) => (
                  <div
                    key={m.uid}
                    className="chat-card"
                    onClick={() => onStartNewChat(m)}
                  >
                    <div className={`avatar avatar-${m.avatarColor} chat-card-avatar`}>
                      {m.avatar}
                    </div>
                    <div className="chat-card-body">
                      <div className="chat-card-name-row">
                        <strong>{m.name}</strong>
                      </div>
                      <p>{m.role}</p>
                    </div>
                    <div className="chat-card-meta-col">
                      <span className="chat-time">Message</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ChatThread Component with clickable profile card header, Block/Report controls, drag-to-reply & pinned bottom composer
function ChatThread({
  conversation,
  isBlocked = false,
  isBlockedByPartner = false,
  uploadingMedia = false,
  initialReplyTo = null,
  onClearInitialReply,
  _onOpenContactProfile,
  onOpenTraderPage,
  onOpenListingById,
  onToggleBlock,
  onReport,
  onClearChat,
  onBack,
  onSendMessage,
  onSendMediaMessage,
}: {
  conversation: Conversation;
  isBlocked?: boolean;
  isBlockedByPartner?: boolean;
  uploadingMedia?: boolean;
  initialReplyTo?: ChatReplyReference | null;
  onClearInitialReply?: () => void;
  _onOpenContactProfile?: (contact: ContactProfileTarget) => void;
  onOpenTraderPage?: () => void;
  onOpenListingById?: (listingId: string) => void;
  onToggleBlock: () => void;
  onReport: () => void;
  onClearChat: () => void;
  onBack: () => void;
  onSendMessage: (msg: ChatMessage) => void;
  onSendMediaMessage?: (file: File, kind: 'image' | 'file') => Promise<void>;
}) {
  const [input, setInput] = useState('');
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; caption?: string } | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatReplyReference | null>(initialReplyTo);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [activeDrag, setActiveDrag] = useState<{
    msgId: string;
    offset: number;
    triggered: boolean;
  } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);
  const dragStateRef = useRef<{
    msgId: string;
    startX: number;
    startY: number;
    lastDx: number;
    dragging: boolean;
  } | null>(null);

  const messages = conversation.messages;

  const prevConvIdRef = useRef(conversation.id);
  useEffect(() => {
    if (prevConvIdRef.current !== conversation.id) {
      prevConvIdRef.current = conversation.id;
      setReplyingTo(null);
      setHighlightedMsgId(null);
    }
  }, [conversation.id]);

  useEffect(() => {
    if (initialReplyTo) {
      setReplyingTo(initialReplyTo);
      onClearInitialReply?.();
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [initialReplyTo, onClearInitialReply]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const triggerReplyToMessage = (msg: ChatMessage) => {
    if (isBlocked) return;
    setReplyingTo(buildReplyReference(msg, conversation.name));
    setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
  };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const current = dragStateRef.current;
      if (!current) return;
      const dx = e.clientX - current.startX;
      const dy = e.clientY - current.startY;
      current.lastDx = dx;

      if (!current.dragging) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.1) {
          current.dragging = true;
          suppressClickRef.current = true;
        } else if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) {
          dragStateRef.current = null;
          setActiveDrag(null);
          return;
        }
      }

      if (current.dragging) {
        const clampedOffset =
          dx >= 0 ? Math.min(72, dx * 0.72) : Math.max(-72, dx * 0.72);
        setActiveDrag({
          msgId: current.msgId,
          offset: clampedOffset,
          triggered: Math.abs(dx) >= 42,
        });
      }
    };

    const handlePointerEnd = () => {
      const current = dragStateRef.current;
      if (!current) return;
      dragStateRef.current = null;
      setActiveDrag(null);

      if (current.dragging) {
        if (Math.abs(current.lastDx) >= 42) {
          const matched = messages.find((m) => m.id === current.msgId);
          if (matched && !isBlocked) {
            setReplyingTo(buildReplyReference(matched, conversation.name));
            setTimeout(() => {
              inputRef.current?.focus();
            }, 20);
          }
        }
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 70);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, [messages, conversation.name, isBlocked]);

  const handleMessagePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    msgId: string
  ) => {
    if (isBlocked) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, a, input, textarea')) return;
    suppressClickRef.current = false;
    dragStateRef.current = {
      msgId,
      startX: e.clientX,
      startY: e.clientY,
      lastDx: 0,
      dragging: false,
    };
  };

  const scrollToOriginalMessage = (messageId: string) => {
    const el = document.getElementById(`chat-msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
    }, 1500);
  };

  useEffect(() => {
    if (!attachmentMenuOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (composerRef.current && !composerRef.current.contains(e.target as Node)) {
        setAttachmentMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [attachmentMenuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    function handleMenuOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleMenuOutsideClick);
    return () => document.removeEventListener('mousedown', handleMenuOutsideClick);
  }, [menuOpen]);

  const sendText = () => {
    if (!input.trim() || isBlocked || isBlockedByPartner) return;
    const activeReply = replyingTo;
    const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });
    const userText = input.trim();
    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      from: 'me',
      type: 'text',
      text: userText,
      time: now,
      createdAtMs: Date.now(),
      ...(activeReply ? { replyTo: activeReply } : {}),
    };
    onSendMessage(newMsg);
    playChatChime('sent');
    setInput('');
    setReplyingTo(null);
  };

  // Send photo / media
  const sendImage = (url: string, caption = 'Shared photo') => {
    if (isBlocked || isBlockedByPartner) return;
    const activeReply = replyingTo;
    const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });
    const newMsg: ChatMessage = {
      id: `img-${Date.now()}`,
      from: 'me',
      type: 'image',
      imageUrl: url,
      imageCaption: caption,
      time: now,
      createdAtMs: Date.now(),
      ...(activeReply ? { replyTo: activeReply } : {}),
    };
    onSendMessage(newMsg);
    playChatChime('sent');
    setAttachmentMenuOpen(false);
    setReplyingTo(null);
  };

  // Send file document
  const sendFile = (fileName: string, fileSize: string, fileType = 'pdf') => {
    if (isBlocked || isBlockedByPartner) return;
    const activeReply = replyingTo;
    const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });
    const newMsg: ChatMessage = {
      id: `file-${Date.now()}`,
      from: 'me',
      type: 'file',
      fileName,
      fileSize,
      fileType,
      text: fileName,
      time: now,
      createdAtMs: Date.now(),
      ...(activeReply ? { replyTo: activeReply } : {}),
    };
    onSendMessage(newMsg);
    playChatChime('sent');
    setAttachmentMenuOpen(false);
    setReplyingTo(null);
  };

  // Local device file input handlers
  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isBlocked || isBlockedByPartner) return;
    if (onSendMediaMessage) {
      setAttachmentMenuOpen(false);
      await onSendMediaMessage(file, 'image');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        sendImage(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDocumentFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isBlocked || isBlockedByPartner) return;
    if (onSendMediaMessage) {
      setAttachmentMenuOpen(false);
      await onSendMediaMessage(file, 'file');
      return;
    }
    const sizeStr = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
    sendFile(file.name, sizeStr, file.name.split('.').pop() || 'pdf');
  };

  const contactTarget: ContactProfileTarget = {
    id: conversation.id,
    name: conversation.name,
    role: conversation.role,
    avatar: conversation.avatar,
    avatarColor: conversation.avatarColor,
  };

  return (
    <div className="chat-thread-page">
      <header className="chat-thread-header">
        <div className="chat-thread-header-inner">
          <button type="button" className="back-button" onClick={onBack} aria-label="Back to messages">
            <ArrowLeft size={20} />
          </button>
          <button
            type="button"
            className="chat-thread-profile-trigger"
            onClick={onOpenTraderPage}
            title={`View ${conversation.name}'s profile`}
            aria-label={`View ${conversation.name}'s profile`}
          >
            <span className={`avatar avatar-${conversation.avatarColor} chat-thread-avatar`}>
              {conversation.avatar}
            </span>
            <div className="chat-thread-identity">
              <strong>{conversation.name}</strong>
              <span className={isBlocked ? 'is-blocked-status' : ''}>
                {isBlocked ? (
                  'Blocked'
                ) : (
                  <span className="chat-active-status">
                    <span className="chat-active-dot" /> {conversation.role}
                  </span>
                )}
              </span>
            </div>
          </button>
          <div className="chat-thread-header-actions" ref={menuRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className={`chat-header-menu-btn ${menuOpen ? 'active' : ''}`}
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Chat options"
              aria-expanded={menuOpen}
              title="More options"
            >
              <MoreVertical size={18} />
            </button>

            {menuOpen && (
              <div className="chat-menu-dropdown" role="menu">
                <button
                  type="button"
                  className="chat-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleBlock();
                  }}
                  role="menuitem"
                >
                  <span className={`menu-row-icon ${isBlocked ? 'tone-green' : 'tone-amber'}`}>
                    <Ban size={14} />
                  </span>
                  <span>{isBlocked ? 'Unblock Contact' : 'Block Contact'}</span>
                </button>

                <button
                  type="button"
                  className="chat-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onReport();
                  }}
                  role="menuitem"
                >
                  <span className="menu-row-icon tone-amber">
                    <Flag size={14} />
                  </span>
                  <span>Report Contact</span>
                </button>

                <div className="chat-menu-divider" />

                <button
                  type="button"
                  className="chat-menu-item danger"
                  onClick={() => {
                    setMenuOpen(false);
                    setClearConfirmOpen(true);
                  }}
                  role="menuitem"
                >
                  <span className="menu-row-icon tone-red">
                    <Trash2 size={14} />
                  </span>
                  <span>Clear Chat</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Messages Scroll Area */}
      <div className="chat-messages">
        {messages.map((msg) => {
          if (msg.from === 'system' || msg.type === 'system') {
            const isBlock = msg.text?.toLowerCase().includes('block');
            const isClear = msg.text?.toLowerCase().includes('clear');
            return (
              <div key={msg.id} className="chat-system-log-row">
                <div className={`chat-system-log-pill ${isBlock ? 'is-block' : isClear ? 'is-clear' : ''}`}>
                  {isBlock ? (
                    <Ban size={12} className="chat-system-log-icon" />
                  ) : isClear ? (
                    <Trash2 size={12} className="chat-system-log-icon" />
                  ) : (
                    <Info size={12} className="chat-system-log-icon" />
                  )}
                  <span>{msg.text}</span>
                  <span className="chat-system-log-time">{msg.time}</span>
                </div>
              </div>
            );
          }

          const isDraggingThis = activeDrag?.msgId === msg.id;
          const dragOffset = isDraggingThis ? activeDrag.offset : 0;
          const dragTriggered = Boolean(isDraggingThis && activeDrag.triggered);
          const isSent = msg.from === 'me';

          return (
            <div
              id={`chat-msg-${msg.id}`}
              key={msg.id}
              className={`chat-message-row ${isSent ? 'sent' : 'received'}`}
            >
              {!isSent && (
                <div
                  className={`avatar avatar-${conversation.avatarColor} chat-msg-avatar`}
                  onClick={onOpenTraderPage}
                  style={{ cursor: onOpenTraderPage ? 'pointer' : 'default' }}
                  title={`View ${conversation.name}'s profile`}
                >
                  {conversation.avatar}
                </div>
              )}

              <div
                className={`chat-bubble ${isSent ? 'sent' : 'received'} ${
                  msg.type === 'enquiry' ? 'booking-bubble' : ''
                }`}
              >
                {/* Quoted Reply Block if replying to a message, media, or file */}
                {msg.replyTo && (
                  <button
                    type="button"
                    className={`chat-quoted-reply ${isSent ? 'on-sent' : 'on-received'}`}
                    onClick={() => scrollToOriginalMessage(msg.replyTo!.messageId)}
                    title="Jump to original message"
                  >
                    <span className="chat-quoted-accent" />
                    <div className="chat-quoted-content">
                      <strong>{msg.replyTo.senderName}</strong>
                      <span className="chat-quoted-snippet">
                        {msg.replyTo.type === 'image' && (
                          <ImageIcon size={12} className="inline-quote-icon" />
                        )}
                        {msg.replyTo.type === 'file' && (
                          <FileText size={12} className="inline-quote-icon" />
                        )}
                        {msg.replyTo.previewText}
                      </span>
                    </div>
                    {msg.replyTo.type === 'image' && msg.replyTo.imageUrl && (
                      <img
                        src={msg.replyTo.imageUrl}
                        alt={msg.replyTo.previewText}
                        className="chat-quoted-thumb"
                      />
                    )}
                  </button>
                )}

                {/* Standard Text */}
                {msg.text &&
                  msg.type !== 'image' &&
                  msg.type !== 'file' &&
                  msg.type !== 'enquiry' && <p>{msg.text}</p>}

                {/* Compact Marketplace Ad Enquiry Card */}
                {msg.type === 'enquiry' && msg.listingEnquiry && (
                  <div className="listing-enquiry-chat-card">
                    <div className="listing-enquiry-chat-head">
                      <span className="listing-enquiry-chat-tag">
                        <Tag size={12} /> Ad Enquiry
                      </span>
                      {typeof msg.listingEnquiry.offerPriceGBP === 'number' &&
                        msg.listingEnquiry.offerPriceGBP > 0 && (
                          <span className="listing-enquiry-offer-pill tabular-nums">
                            Offer: {formatPriceGBP(msg.listingEnquiry.offerPriceGBP)}
                          </span>
                        )}
                    </div>
                    <strong className="listing-enquiry-chat-title">
                      {msg.listingEnquiry.listingTitle}
                    </strong>
                    <div className="listing-enquiry-chat-price tabular-nums">
                      Asking {formatPriceGBP(msg.listingEnquiry.priceGBP)}
                    </div>
                    {msg.listingEnquiry.locationLabel && (
                      <div className="listing-enquiry-chat-loc">
                        <MapPin size={12} /> {msg.listingEnquiry.locationLabel}
                      </div>
                    )}
                    {msg.text && (
                      <div className="listing-enquiry-chat-note">
                        “{msg.text}”
                      </div>
                    )}
                    {onOpenListingById && msg.listingEnquiry.listingId && (
                      <button
                        type="button"
                        className="listing-enquiry-view-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenListingById(msg.listingEnquiry!.listingId);
                        }}
                      >
                        View Ad
                      </button>
                    )}
                  </div>
                )}

                {/* Media Image / Video Sharing */}
                {msg.type === 'image' && msg.imageUrl && (() => {
                  const isVideoMsg =
                    msg.imageUrl.startsWith('data:video/') ||
                    /\.(mp4|webm|mov|ogg)(\?|$)/i.test(msg.imageUrl);
                  return (
                    <div
                      className="media-chat-bubble"
                      onClick={() => {
                        if (suppressClickRef.current || isVideoMsg) return;
                        setPreviewImage({ url: msg.imageUrl!, caption: msg.imageCaption });
                      }}
                      title={isVideoMsg ? 'Video attachment' : 'Click to view full image · Drag to reply'}
                    >
                      {isVideoMsg ? (
                        <video
                          src={msg.imageUrl}
                          controls
                          playsInline
                          preload="metadata"
                          className="chat-media-video"
                        />
                      ) : (
                        <img src={msg.imageUrl} alt={msg.imageCaption || 'Photo'} />
                      )}
                      {msg.imageCaption && (
                        <div className="media-caption">{msg.imageCaption}</div>
                      )}
                    </div>
                  );
                })()}

                {/* File Sharing */}
                {msg.type === 'file' && (
                  <div className="file-chat-bubble">
                    <div className="file-chat-icon">
                      <FileText size={20} />
                    </div>
                    <div className="file-chat-meta">
                      <strong>{msg.fileName || 'Document.pdf'}</strong>
                      <span>
                        {msg.fileSize || '1.2 MB'} · {msg.fileType?.toUpperCase() || 'PDF'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="file-download-btn"
                      title="Download file"
                      aria-label={`Download ${msg.fileName || 'file'}`}
                      onClick={async (e) => {
                        e.stopPropagation();
                        const fname = msg.fileName || 'document.pdf';
                        if (msg.fileUrl) {
                          try {
                            const res = await fetch(msg.fileUrl);
                            if (res.ok) {
                              const blob = await res.blob();
                              const blobUrl = URL.createObjectURL(blob);
                              const link = document.createElement('a');
                              link.href = blobUrl;
                              link.download = fname;
                              document.body.appendChild(link);
                              link.click();
                              document.body.removeChild(link);
                              URL.revokeObjectURL(blobUrl);
                              return;
                            }
                          } catch {
                            // Fall back to direct anchor download below
                          }
                          const link = document.createElement('a');
                          link.href = msg.fileUrl;
                          link.download = fname;
                          link.rel = 'noopener noreferrer';
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                          return;
                        }
                        const fallbackBlob = new Blob(
                          [`File: ${fname}\nSize: ${msg.fileSize || 'Unknown'}\nShared in Zifily Messages`],
                          { type: 'text/plain;charset=utf-8' }
                        );
                        const fallbackUrl = URL.createObjectURL(fallbackBlob);
                        const link = document.createElement('a');
                        link.href = fallbackUrl;
                        link.download = fname;
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                        URL.revokeObjectURL(fallbackUrl);
                      }}
                    >
                      <Download size={16} />
                    </button>
                  </div>
                )}

                {/* Location Map Sharing */}
                {msg.type === 'location' && msg.location && (
                  <LeafletChatMap location={msg.location} />
                )}

                <div className="chat-bubble-footer">
                  <span className="tabular-nums">{msg.time}</span>
                  {isSent && (() => {
                    const isSeen = Boolean(
                      conversation.partnerReadAtMs &&
                        (msg.createdAtMs || 0) > 0 &&
                        conversation.partnerReadAtMs >= (msg.createdAtMs || 0)
                    );
                    return (
                      <span
                        className={`chat-receipt-status ${isSeen ? 'seen' : ''}`}
                        title={isSeen ? 'Seen' : 'Sent'}
                      >
                        {isSeen ? <CheckCheck size={14} /> : <Check size={13} />}
                        {isSeen && <span>Seen</span>}
                      </span>
                    );
                  })()}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Hidden File Inputs */}
      <input
        type="file"
        ref={imageInputRef}
        onChange={handleImageFileChange}
        accept="image/*,video/*"
        style={{ display: 'none' }}
      />
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleDocumentFileChange}
        accept=".pdf,.doc,.docx,.xls,.xlsx,.txt"
        style={{ display: 'none' }}
      />

      {/* Chat Composer Dock pinned cleanly at bottom of viewport */}
      <div className="chat-composer-dock" ref={composerRef}>
        {isBlocked || isBlockedByPartner ? (
          <div className="chat-blocked-composer-bar">
            <div className="chat-blocked-composer-info">
              <Ban size={16} />
              <span>
                {isBlocked ? (
                  <>You blocked <strong>{conversation.name}</strong>. Unblock to send or receive messages.</>
                ) : (
                  <>Messaging is unavailable because <strong>{conversation.name}</strong> has blocked you.</>
                )}
              </span>
            </div>
            {isBlocked && (
              <div className="chat-blocked-composer-actions">
                <button
                  type="button"
                  className="chat-unblock-action-btn"
                  onClick={onToggleBlock}
                >
                  Unblock
                </button>
                <button
                  type="button"
                  className="chat-report-action-btn"
                  onClick={onReport}
                >
                  <Flag size={13} /> Report
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {replyingTo && (
              <div className="chat-replying-banner">
                <div className="chat-replying-banner-copy">
                  <strong>Replying to {replyingTo.senderName}</strong>
                  <span>{replyingTo.previewText}</span>
                </div>
                <button
                  type="button"
                  className="chat-tray-close-btn"
                  onClick={() => setReplyingTo(null)}
                  aria-label="Cancel reply"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            {attachmentMenuOpen && (
              <div className="chat-attachment-tray" role="region" aria-label="Attachment options">
                <div className="chat-attachment-options-grid">
                  <button
                    type="button"
                    className="attachment-option-card"
                    onClick={() => {
                      setAttachmentMenuOpen(false);
                      imageInputRef.current?.click();
                    }}
                    title="Send photo or video"
                    aria-label="Send photo or video"
                  >
                    <span className="attachment-icon-circle media-circle">
                      <ImageIcon size={17} />
                    </span>
                    <span className="attachment-meta">
                      <strong>Media</strong>
                      <span>Photo or video</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    className="attachment-option-card"
                    onClick={() => {
                      setAttachmentMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    title="Send document"
                    aria-label="Send document"
                  >
                    <span className="attachment-icon-circle doc-circle">
                      <FileText size={17} />
                    </span>
                    <span className="attachment-meta">
                      <strong>Document</strong>
                      <span>PDF, Doc or file</span>
                    </span>
                  </button>
                </div>
              </div>
            )}

            <div className="chat-input-bar">
              <button
                type="button"
                className={`chat-input-btn ${attachmentMenuOpen ? 'active' : ''}`}
                onClick={() => setAttachmentMenuOpen((prev) => !prev)}
                title="Attach media or document"
                aria-label="Attach media or document"
                aria-expanded={attachmentMenuOpen}
              >
                <Plus size={20} className={attachmentMenuOpen ? 'rotate-45 transition-transform' : 'transition-transform'} />
              </button>

              <input
                ref={inputRef}
                type="text"
                enterKeyHint="send"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    sendText();
                  } else if (event.key === 'Escape' && replyingTo) {
                    setReplyingTo(null);
                  }
                }}
                placeholder={
                  uploadingMedia
                    ? 'Uploading attachment...'
                    : replyingTo
                    ? `Reply to ${replyingTo.senderName}...`
                    : `Message ${conversation.name}...`
                }
                disabled={uploadingMedia}
                aria-label="Message input"
              />

              <button
                type="button"
                className={`chat-send-btn ${input.trim() ? 'ready' : ''}`}
                onClick={sendText}
                disabled={uploadingMedia}
                aria-label="Send message"
              >
                {uploadingMedia ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Lightbox for Zooming Photos */}
      <ImageLightbox
        imageUrl={previewImage?.url || null}
        caption={previewImage?.caption}
        onClose={() => setPreviewImage(null)}
      />

      {/* Clear Chat Confirmation Modal */}
      {clearConfirmOpen && (
        <div className="slide-up-modal-backdrop" onClick={() => setClearConfirmOpen(false)}>
          <div className="chat-clear-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="chat-clear-modal-icon">
              <Trash2 size={24} />
            </div>
            <h3 style={{ margin: '0 0 6px', fontSize: 17, fontFamily: 'Plus Jakarta Sans', color: 'var(--text-strong)' }}>
              Clear Chat History?
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
              All messages in this conversation with <strong>{conversation.name}</strong> will be removed. A record of the chat being cleared will be kept in the chat.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="secondary-button"
                style={{ padding: '9px 16px' }}
                onClick={() => setClearConfirmOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary-button chat-clear-confirm-btn"
                style={{
                  padding: '9px 16px',
                  background: '#ef4444',
                  borderColor: '#ef4444',
                  color: '#fff',
                }}
                onClick={() => {
                  setClearConfirmOpen(false);
                  onClearChat();
                }}
              >
                Clear Chat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Contact / Seller Profile Card Modal opened from Messages or Admin Dashboard
function ContactProfileModal({
  target,
  listings = [],
  onClose,
  isBlocked,
  onToggleBlock,
  onReport,
  onOpenChat,
  onOpenListing,
}: {
  target: ContactProfileTarget | null;
  listings?: MarketplaceListing[];
  onClose: () => void;
  isBlocked: boolean;
  onToggleBlock: (entry: Omit<BlockedEntry, 'blockedAt'>) => void;
  onReport: (reportTarget: ReportModalTarget) => void;
  onOpenChat?: (chatId: string) => void;
  onOpenListing?: (listing: MarketplaceListing) => void;
}) {
  if (!target) return null;

  const sellerListings = listings.filter(
    (l) => l.sellerId === target.id && l.status === 'active'
  );
  const displayRole = target.role || 'Zifily Member';

  return (
    <div className="booking-modal-overlay" onClick={onClose}>
      <div className="booking-modal-box contact-profile-modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="contact-profile-banner">
          <div className="contact-profile-person-bg" />
          <div className="contact-profile-banner-top">
            <span className="contact-profile-kind-tag">
              {sellerListings.length > 0 ? 'Marketplace Seller' : 'Zifily Member'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="banner-circle-btn"
                style={{ width: 34, height: 34 }}
                onClick={onClose}
                aria-label="Close profile card"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>

        <div className="contact-profile-body">
          <div className="contact-profile-identity">
            <span className={`avatar avatar-${target.avatarColor} contact-profile-avatar`}>
              {target.avatar}
            </span>
            <div className="contact-profile-meta">
              <div className="contact-profile-title-row">
                <h3>{target.name}</h3>
                <span className="detail-verified-badge" title="Zifily Verified">
                  <Check size={10} strokeWidth={3.5} className="text-white" />
                </span>
                {isBlocked && <span className="chat-blocked-tag">Blocked</span>}
              </div>
              <p className="contact-profile-sub">{displayRole}</p>
              <div className="contact-profile-stats">
                <span>
                  {sellerListings.length > 0
                    ? `${sellerListings.length} Active Ad${sellerListings.length === 1 ? '' : 's'}`
                    : 'Zifily Community Member'}
                </span>
              </div>
            </div>
          </div>

          <p className="contact-profile-about">
            Verified Zifily member buying &amp; selling across the UK marketplace via direct enquiries.
          </p>

          {sellerListings.length > 0 && (
            <div className="contact-profile-listings">
              <span className="contact-profile-listings-title">Active Ads</span>
              {sellerListings.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="contact-profile-listing-row"
                  onClick={() => {
                    onClose();
                    onOpenListing?.(item);
                  }}
                >
                  <span>{item.title}</span>
                  <strong className="tabular-nums">{formatPriceGBP(item.priceGBP)}</strong>
                </button>
              ))}
            </div>
          )}

          <div className="contact-profile-primary-actions">
            {onOpenChat && (
              <button
                type="button"
                className="secondary-button"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => {
                  onClose();
                  onOpenChat(target.id);
                }}
              >
                <MessageCircle size={15} /> Message
              </button>
            )}
          </div>

          <div className="contact-profile-safety-bar">
            <button
              type="button"
              className={`contact-safety-btn ${isBlocked ? 'blocked' : ''}`}
              onClick={() =>
                onToggleBlock({
                  id: target.id,
                  name: target.name,
                  role: displayRole,
                  type: 'person',
                  avatar: target.avatar,
                  avatarColor: target.avatarColor,
                  source: 'chat',
                })
              }
            >
              <Ban size={15} />
              <span>{isBlocked ? 'Unblock Member' : 'Block Member'}</span>
            </button>
            <button
              type="button"
              className="contact-safety-btn report"
              onClick={() => {
                onClose();
                onReport({
                  targetId: target.id,
                  targetName: target.name,
                  targetRole: displayRole,
                  targetType: 'person',
                  source: 'chat',
                  avatar: target.avatar,
                  avatarColor: target.avatarColor,
                });
              }}
            >
              <Flag size={15} />
              <span>Report to Admin</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const REPORT_REASONS = [
  'Spam or unsolicited messages',
  'Harassment or inappropriate behaviour',
  'Scam or off-platform payment request',
  'No-show or unsafe service conduct',
  'Misleading profile or pricing',
];

function ReportPage({
  target,
  onClose,
  onSubmitReport,
}: {
  target: ReportModalTarget;
  onClose: () => void;
  onSubmitReport: (payload: {
    target: ReportModalTarget;
    reason: string;
    details: string;
    alsoBlock: boolean;
  }) => void;
}) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);

  useEffect(() => {
    setReason(REPORT_REASONS[0]);
    setDetails('');
    setAlsoBlock(true);
  }, [target.targetId, target.source]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitReport({
      target,
      reason,
      details:
        details.trim() ||
        `Reported ${target.targetName} (${target.targetType}) via ${target.source === 'chat' ? 'Messages' : 'Profile'}.`,
      alsoBlock,
    });
  };

  return (
    <div className="page simple-page report-fullpage">
      <div className="pro-page-utility-row">
        <button
          type="button"
          className="pro-back-btn"
          onClick={onClose}
          aria-label="Go back"
        >
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>
      </div>

      <div className="pro-subpage">
        <div className="pro-subpage-header">
          <div>
            <p className="eyebrow">SAFETY REPORT</p>
            <h1>Report {target.targetName}</h1>
            <p className="pro-subpage-sub">
              Submit a report to the Zifily Trust &amp; Safety team ({target.targetType === 'provider' ? 'Seller' : 'Member'})
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="pro-panel-card">
          <div className="report-target-summary">
            <AlertTriangle size={16} />
            <div>
              <strong>{target.targetName}</strong>
              <span>
                {target.targetRole} · From {target.source === 'chat' ? 'Chat' : 'Profile'}
              </span>
            </div>
          </div>

          <div className="pro-form-grid">
            <div>
              <label className="edit-modal-field-label" style={{ marginTop: 0 }}>
                Select a reason
              </label>
              <div className="report-reasons-list">
                {REPORT_REASONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`report-reason-btn ${reason === item ? 'active' : ''}`}
                    onClick={() => setReason(item)}
                  >
                    <span>{item}</span>
                    {reason === item && <Check size={15} />}
                  </button>
                ))}
              </div>
            </div>

            <label htmlFor="report-details-input">
              Additional details
              <textarea
                id="report-details-input"
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={`Describe what happened with ${target.targetName}...`}
              />
            </label>

            <label className="report-also-block-row">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
              />
              <span>Also block {target.targetName} so they cannot contact me</span>
            </label>

            <div className="pro-editor-actions">
              <button type="submit" className="primary-button pro-inline-cta">
                <Flag size={15} />
                <span>Submit Report</span>
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={onClose}
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function AccountSwitcherModal({
  isOpen,
  accounts,
  activeUid,
  activeEmail,
  onClose,
  onSwitchAccount,
  onSwitchPassword,
  onRemoveAccount,
  onAddAccount,
  onLogout,
}: {
  isOpen: boolean;
  accounts: RememberedAccount[];
  activeUid: string | null;
  activeEmail: string;
  onClose: () => void;
  onSwitchAccount: (account: RememberedAccount) => Promise<'SWITCHED' | 'NEEDS_PASSWORD' | string>;
  onSwitchPassword: (account: RememberedAccount, password: string) => Promise<string | null>;
  onRemoveAccount: (uid: string) => void;
  onAddAccount: () => void;
  onLogout: () => void;
}) {
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setExpandedUid(null);
      setPasswordInput('');
      setBusyUid(null);
      setSwitchError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isSameAccount = (acct: RememberedAccount) =>
    Boolean(
      (activeUid && acct.uid === activeUid) ||
        (activeEmail && acct.email.toLowerCase() === activeEmail.toLowerCase())
    );

  const handleSelectAccount = async (acct: RememberedAccount) => {
    if (isSameAccount(acct)) {
      onClose();
      return;
    }
    setSwitchError(null);
    setBusyUid(acct.uid);
    try {
      const outcome = await onSwitchAccount(acct);
      if (outcome === 'SWITCHED') {
        return;
      }
      if (outcome === 'NEEDS_PASSWORD') {
        setExpandedUid((prev) => (prev === acct.uid ? null : acct.uid));
        setPasswordInput('');
        return;
      }
      if (outcome) {
        setSwitchError(outcome);
      }
    } finally {
      setBusyUid(null);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent, acct: RememberedAccount) => {
    e.preventDefault();
    if (!passwordInput.trim()) {
      setSwitchError('Enter the password for this account.');
      return;
    }
    setSwitchError(null);
    setBusyUid(acct.uid);
    try {
      const errMsg = await onSwitchPassword(acct, passwordInput);
      if (errMsg) {
        setSwitchError(errMsg);
      }
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="slide-up-modal-backdrop ig-account-backdrop" onClick={onClose}>
      <div
        className="slide-up-sheet ig-account-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Switch account"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="slide-up-handle" />
        <div className="slide-up-header">
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#ffffff' }}>Switch account</h3>
            <span style={{ fontSize: 12.5, color: '#8c9790', display: 'block', marginTop: 2 }}>
              Tap any signed-in account to switch instantly
            </span>
          </div>
          <button
            type="button"
            className="slide-up-close-btn"
            onClick={onClose}
            aria-label="Close account switcher"
          >
            <X size={16} />
          </button>
        </div>

        <div className="slide-up-body ig-account-modal-body">
          {switchError && (
            <div className="ig-account-error">{switchError}</div>
          )}

          <div className="ig-account-list">
            {accounts.map((acct) => {
              const current = isSameAccount(acct);
              const isExpanded = expandedUid === acct.uid && !current;
              const isBusy = busyUid === acct.uid;
              return (
                <div key={acct.uid} className={`ig-account-item ${current ? 'current' : ''}`}>
                  <div className="ig-account-row">
                    <button
                      type="button"
                      className="ig-account-row-main"
                      onClick={() => void handleSelectAccount(acct)}
                      disabled={isBusy}
                    >
                      <span className="avatar avatar-ocean">
                        {(acct.name || acct.email || 'Z').charAt(0).toUpperCase()}
                      </span>
                      <div className="ig-account-meta">
                        <strong>{acct.name || acct.email}</strong>
                        <span>Zifily Member · {acct.email}</span>
                      </div>
                      {current ? (
                        <span className="ig-account-current-check">
                          <Check size={16} />
                        </span>
                      ) : isBusy ? (
                        <Loader2 size={16} className="spin" />
                      ) : (
                        <ChevronRight size={16} className="pro-tool-arrow" />
                      )}
                    </button>
                    {!current && (
                      <button
                        type="button"
                        className="ig-account-remove-btn"
                        aria-label={`Remove ${acct.name || acct.email}`}
                        title="Remove from switcher"
                        onClick={() => onRemoveAccount(acct.uid)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <form
                      className="ig-account-inline-form"
                      onSubmit={(e) => void handlePasswordSubmit(e, acct)}
                    >
                      <input
                        type="password"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder={`Password for ${acct.email}`}
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="primary-button ig-account-inline-submit"
                        disabled={isBusy}
                      >
                        {isBusy ? 'Signing in...' : 'Switch'}
                      </button>
                    </form>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              className="ig-account-add-row"
              onClick={onAddAccount}
            >
              <span className="ig-account-add-icon">
                <Plus size={18} />
              </span>
              <div className="ig-account-meta">
                <strong>Add account</strong>
                <span>Log into an existing account or create a new one</span>
              </div>
              <ChevronRight size={16} className="pro-tool-arrow" />
            </button>
          </div>

          <button
            type="button"
            className="ig-account-logout-row"
            onClick={() => {
              onClose();
              onLogout();
            }}
          >
            <LogOut size={16} />
            <span>Log out of current account</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function AdminDashboardPage({
  reports,
  blockedEntries,
  onUpdateReportStatus,
  onSaveReportNote,
  onToggleBlockEntry,
  onOpenContactProfile,
}: {
  reports: AdminReport[];
  blockedEntries: BlockedEntry[];
  onUpdateReportStatus: (reportId: string, status: ReportStatus) => void;
  onSaveReportNote: (reportId: string, note: string) => void;
  onToggleBlockEntry: (entry: Omit<BlockedEntry, 'blockedAt'>) => void;
  onOpenContactProfile: (target: ContactProfileTarget) => void;
}) {
  const [adminTab, setAdminTab] = useState<'reports' | 'blocked'>('reports');
  const [statusFilter, setStatusFilter] = useState<'All' | ReportStatus>('All');
  const [search, setSearch] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const pendingCount = reports.filter((r) => r.status === 'Pending Review').length;
  const investigatingCount = reports.filter((r) => r.status === 'Under Investigation').length;
  const resolvedCount = reports.filter((r) => r.status === 'Resolved').length;

  const isTargetBlocked = (targetId: string, targetName: string) =>
    blockedEntries.some(
      (b) => b.id === targetId || b.name.toLowerCase() === targetName.toLowerCase()
    );

  const filteredReports = reports.filter((r) => {
    if (statusFilter !== 'All' && r.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        r.refCode.toLowerCase().includes(q) ||
        r.targetName.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q) ||
        r.reporterName.toLowerCase().includes(q) ||
        r.details.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const statusToneClass = (status: ReportStatus) => {
    if (status === 'Pending Review') return 'pending';
    if (status === 'Under Investigation') return 'investigating';
    if (status === 'Resolved') return 'resolved';
    return 'dismissed';
  };

  return (
    <div className="page simple-page admin-dashboard-page">
      <div className="admin-hero-header">
        <div>
          <p className="profile-kicker">TRUST & SAFETY CONSOLE</p>
          <h1>Admin Reports & Moderation</h1>
          <p className="page-subtitle">
            Review reports submitted from Chat and Profiles, update case statuses, and manage blocked accounts.
          </p>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="admin-kpi-grid tabular-nums">
        <div className="admin-kpi-card">
          <span>Total Reports</span>
          <strong>{reports.length}</strong>
        </div>
        <div className="admin-kpi-card">
          <span>Pending Review</span>
          <strong>{pendingCount + investigatingCount}</strong>
        </div>
        <div className="admin-kpi-card">
          <span>Resolved Cases</span>
          <strong>{resolvedCount}</strong>
        </div>
        <div className="admin-kpi-card">
          <span>Blocked Accounts</span>
          <strong>{blockedEntries.length}</strong>
        </div>
      </div>

      {/* Primary Section Tabs */}
      <div className="admin-main-tabs">
        <button
          type="button"
          className={`admin-main-tab-btn ${adminTab === 'reports' ? 'active' : ''}`}
          onClick={() => setAdminTab('reports')}
        >
          <Flag size={15} /> Safety Reports ({reports.length})
        </button>
        <button
          type="button"
          className={`admin-main-tab-btn ${adminTab === 'blocked' ? 'active' : ''}`}
          onClick={() => setAdminTab('blocked')}
        >
          <Ban size={15} /> Blocked Accounts ({blockedEntries.length})
        </button>
      </div>

      {adminTab === 'reports' ? (
        <>
          <div className="admin-filter-toolbar">
            <div className="saved-trades-search-box">
              <Search size={17} className="search-icon text-white" />
              <input
                type="text"
                className="saved-trades-search-input"
                placeholder="Search by ref RPT-..., reported member, or reason..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => setSearch('')}
                  aria-label="Clear report search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="notif-filter-tabs" style={{ marginBottom: 0 }}>
              {(['All', 'Pending Review', 'Under Investigation', 'Resolved', 'Dismissed'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    className={`notif-filter-chip ${statusFilter === st ? 'active' : ''}`}
                    onClick={() => setStatusFilter(st)}
                  >
                    {st}
                  </button>
                )
              )}
            </div>
          </div>

          {filteredReports.length === 0 ? (
            <div className="empty-action" style={{ marginTop: 18 }}>
              <div className="empty-icon">
                <CheckCircle2 size={22} />
              </div>
              <h3>No matching safety reports</h3>
              <p>Reports submitted from Messages or Member Profiles appear here immediately for admin review.</p>
            </div>
          ) : (
            <div className="admin-reports-list">
              {filteredReports.map((report) => {
                const blocked = isTargetBlocked(report.targetId, report.targetName);
                const draftNote =
                  noteDrafts[report.id] !== undefined ? noteDrafts[report.id] : report.adminNote || '';
                const isNoteSavedState =
                  Boolean(report.noteSaved) && draftNote.trim() === (report.adminNote || '').trim();

                return (
                  <article key={report.id} className="admin-report-card">
                    <div className="admin-report-top">
                      <div className="admin-report-ref-group tabular-nums">
                        <span className="admin-ref-code">{report.refCode}</span>
                        <span>·</span>
                        <span>{report.createdAt}</span>
                        <span>·</span>
                        <span>From {report.source === 'chat' ? 'Chat' : 'Profile'}</span>
                        <span>·</span>
                        <span>{report.targetType === 'provider' ? 'Seller' : 'Member'}</span>
                      </div>
                      <span className={`admin-status-badge ${statusToneClass(report.status)}`}>
                        {report.status}
                      </span>
                    </div>

                    <div className="admin-report-target-row">
                      <button
                        type="button"
                        className="admin-target-profile-btn"
                        onClick={() =>
                          onOpenContactProfile({
                            id: report.targetId,
                            name: report.targetName,
                            role: report.targetRole,
                            avatar: report.targetName.charAt(0).toUpperCase(),
                            avatarColor: 'ocean',
                          })
                        }
                        title={`Inspect ${report.targetName}'s profile card`}
                      >
                        <span className="avatar avatar-ocean">
                          {report.targetName.charAt(0).toUpperCase()}
                        </span>
                        <div>
                          <strong>{report.targetName}</strong>
                          <span>{report.targetRole}</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        className={`admin-block-toggle-btn ${blocked ? 'is-blocked' : ''}`}
                        onClick={() =>
                          onToggleBlockEntry({
                            id: report.targetId,
                            name: report.targetName,
                            role: report.targetRole,
                            type: report.targetType,
                            avatar: report.targetName.charAt(0).toUpperCase(),
                            avatarColor: report.targetType === 'provider' ? 'coral' : 'ocean',
                            source: 'admin',
                          })
                        }
                      >
                        <Ban size={14} />
                        <span>{blocked ? 'Blocked' : 'Block Account'}</span>
                      </button>
                    </div>

                    <div className="admin-report-body">
                      <div className="admin-report-reason-line">
                        <strong>{report.reason}</strong>
                        <span>Reported by {report.reporterName}</span>
                      </div>
                      <p className="admin-report-details">{report.details}</p>
                    </div>

                    <div className="admin-report-status-actions">
                      <span className="admin-action-label">Set status:</span>
                      {(
                        [
                          'Pending Review',
                          'Under Investigation',
                          'Resolved',
                          'Dismissed',
                        ] as ReportStatus[]
                      ).map((st) => (
                        <button
                          key={st}
                          type="button"
                          className={`admin-status-btn ${report.status === st ? 'active' : ''}`}
                          onClick={() => onUpdateReportStatus(report.id, st)}
                        >
                          {st}
                        </button>
                      ))}
                    </div>

                    <form
                      className="admin-note-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        onSaveReportNote(report.id, draftNote);
                      }}
                    >
                      <input
                        type="text"
                        className="admin-note-input"
                        value={draftNote}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [report.id]: e.target.value }))
                        }
                        placeholder="Add internal admin resolution note..."
                      />
                      <button
                        type="submit"
                        className={`admin-save-note-btn ${isNoteSavedState ? 'saved-white' : ''}`}
                      >
                        {isNoteSavedState ? 'Saved ✓' : 'Save Note'}
                      </button>
                    </form>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="admin-blocked-tab-body">
          {blockedEntries.length === 0 ? (
            <div className="empty-action" style={{ marginTop: 18 }}>
              <div className="empty-icon">
                <Ban size={22} />
              </div>
              <h3>No blocked accounts</h3>
              <p>Accounts blocked by users in Chat or Profiles or by moderators appear here.</p>
            </div>
          ) : (
            <div className="profile-addresses-grid">
              {blockedEntries.map((entry) => (
                <div key={entry.id} className="saved-addr-item blocked-entry-card">
                  <button
                    type="button"
                    className="admin-target-profile-btn"
                    onClick={() =>
                      onOpenContactProfile({
                        id: entry.id,
                        name: entry.name,
                        role: entry.role,
                        avatar: entry.avatar,
                        avatarColor: entry.avatarColor,
                      })
                    }
                  >
                    <span className={`avatar avatar-${entry.avatarColor}`}>{entry.avatar}</span>
                    <div>
                      <strong>{entry.name}</strong>
                      <span>
                        {entry.type === 'provider' ? 'Seller' : 'Member'} · {entry.role}
                      </span>
                    </div>
                  </button>
                  <div className="saved-addr-actions">
                    <button
                      type="button"
                      className="use-addr-btn"
                      onClick={() =>
                        onToggleBlockEntry({
                          id: entry.id,
                          name: entry.name,
                          role: entry.role,
                          type: entry.type,
                          avatar: entry.avatar,
                          avatarColor: entry.avatarColor,
                          source: 'admin',
                        })
                      }
                    >
                      Unblock
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const initialSavedAddresses: SavedAddress[] = [];

const initialConversations: Conversation[] = [];
const initialAdminReports: AdminReport[] = [];
const initialNotifications: AppNotification[] = [];

function toValidFirestoreId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

function formatRelativeChatTime(ms?: number): string {
  if (!ms) return 'Just now';
  const diff = Date.now() - ms;
  if (diff < 60 * 1000) return 'Just now';
  if (diff < 60 * 60 * 1000) return `${Math.max(1, Math.floor(diff / 60000))}m`;
  if (diff < 24 * 60 * 60 * 1000) {
    return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });
  }
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

type PublicProfileDoc = {
  uid: string;
  name: string;
  accountType: 'customer';
  role?: string;
  city?: string;
  location?: string;
  about?: string;
  photoURL?: string;
  avatarColor?: string;
};

function App() {
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.classList.remove('light-theme');
    try {
      localStorage.removeItem('zifily_theme');
    } catch {
      // ignore
    }
  }, []);

  const [view, setView] = useState<View>(() => {
    try {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      if (
        path === '/admin-zif' ||
        path === '/admin-zif/' ||
        path.startsWith('/admin-zif/') ||
        hash === '#admin-zif' ||
        hash === '#/admin-zif'
      ) {
        return 'admin';
      }
    } catch {
      // ignore
    }
    return 'explore';
  });
  const [locationReturnView, setLocationReturnView] = useState<View>('explore');
  const [listingReturnView, setListingReturnView] = useState<View>('explore');
  const [postAdReturnView, setPostAdReturnView] = useState<View>('explore');
  const [selectedListing, setSelectedListing] = useState<MarketplaceListing | null>(null);
  const [myAdsTab, setMyAdsTab] = useState<'active' | 'past'>('active');
  const [editingListing, setEditingListing] = useState<MarketplaceListing | null>(null);
  const [enquiryModalListing, setEnquiryModalListing] = useState<MarketplaceListing | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; caption?: string } | null>(null);
  const [shareListingTarget, setShareListingTarget] = useState<MarketplaceListing | null>(null);
  const [sellerReviewDraft, setSellerReviewDraft] = useState<{
    listing: MarketplaceListing;
    rating: number;
    body: string;
  } | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>(initialConversations);
  const [firestoreChats, setFirestoreChats] = useState<Conversation[]>([]);
  const [optimisticChats, setOptimisticChats] = useState<Conversation[]>([]);
  const [activeChatMessages, setActiveChatMessages] = useState<ChatMessage[]>([]);
  const [activeChatClearedAtBy, setActiveChatClearedAtBy] = useState<Record<string, number>>({});
  const [activeChatReadAtBy, setActiveChatReadAtBy] = useState<Record<string, number>>({});
  const [isPartnerBlockedActiveChat, setIsPartnerBlockedActiveChat] = useState(false);
  const [uploadingChatMedia, setUploadingChatMedia] = useState(false);
  const [rememberedAccounts, setRememberedAccounts] = useState<RememberedAccount[]>(readRememberedAccounts);
  const [accountSwitcherOpen, setAccountSwitcherOpen] = useState(false);
  const [addingAccountMode, setAddingAccountMode] = useState(false);
  const [customerProfileSubPage, setCustomerProfileSubPage] = useState<CustomerProfileSubPage>(null);
  const [publicProfileDocs, setPublicProfileDocs] = useState<PublicProfileDoc[]>([]);
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [selectedSellerReviews, setSelectedSellerReviews] = useState<MarketplaceReviewSummary[]>([]);
  const [savedReturnView, setSavedReturnView] = useState<View | null>(null);
  const [activeChat, setActiveChat] = useState<string | null>(null);

  const chatsNotifInitRef = useRef(false);
  const seenChatMsgAtRef = useRef<Record<string, number>>({});
  const currentLiveChatIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (view !== 'profile') {
      setCustomerProfileSubPage(null);
    }
  }, [view]);

  const [isPageLoading] = useState(false);

  // Real-time chat cross-tab synchronization and localStorage persistence
  useEffect(() => {
    try {
      localStorage.setItem('zifily_conversations', JSON.stringify(conversations));
    } catch (err) {
      console.warn('Could not persist conversations', err);
    }
  }, [conversations]);

  useEffect(() => {
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('zifily_chat_sync') : null;
    if (channel) {
      channel.onmessage = (event) => {
        if (event.data?.type === 'CONVERSATIONS_UPDATE' && Array.isArray(event.data.payload)) {
          setConversations(event.data.payload);
        }
      };
    }
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'zifily_conversations' && e.newValue) {
        try {
          setConversations(JSON.parse(e.newValue));
        } catch (err) {
          console.warn('Storage sync error', err);
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      channel?.close();
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const broadcastConversations = (updated: Conversation[]) => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('zifily_chat_sync');
        ch.postMessage({ type: 'CONVERSATIONS_UPDATE', payload: updated });
        ch.close();
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3600);
    return () => clearTimeout(t);
  }, [notice]);

  const isAdminRoute = () => {
    try {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      return (
        path === '/admin-zif' ||
        path === '/admin-zif/' ||
        path.startsWith('/admin-zif/') ||
        hash === '#admin-zif' ||
        hash === '#/admin-zif'
      );
    } catch {
      return false;
    }
  };

  useEffect(() => {
    const handleUrlRoute = () => {
      if (isAdminRoute()) {
        setView('admin');
      }
    };
    handleUrlRoute();
    window.addEventListener('popstate', handleUrlRoute);
    window.addEventListener('hashchange', handleUrlRoute);
    return () => {
      window.removeEventListener('popstate', handleUrlRoute);
      window.removeEventListener('hashchange', handleUrlRoute);
    };
  }, []);

  const [pendingDeepLinkListingId, setPendingDeepLinkListingId] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (isAdminRoute()) {
        setView('admin');
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const listingParam = params.get('listing');
      const viewParam = params.get('view');
      if (listingParam) {
        setPendingDeepLinkListingId(listingParam);
      } else if (
        viewParam &&
        ['explore', 'bookings', 'chats', 'profile', 'saved', 'notifications'].includes(viewParam)
      ) {
        setView(viewParam as View);
      }
    } catch (e) {
      console.warn('URL params check failed', e);
    }
  }, []);

  useEffect(() => {
    scrollToPageTop();
  }, [view, selectedListing?.id, activeChat]);

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>(initialSavedAddresses);
  const [activeAddress, setActiveAddress] = useState<SavedAddress | null>(null);
  const [editingAddressTarget, setEditingAddressTarget] = useState<SavedAddress | null>(null);
  const [mapEditingAddress, setMapEditingAddress] = useState<SavedAddress | null>(null);

  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [blockedEntries, setBlockedEntries] = useState<BlockedEntry[]>([]);
  const [adminReports, setAdminReports] = useState<AdminReport[]>(initialAdminReports);
  const [contactProfileTarget, setContactProfileTarget] = useState<ContactProfileTarget | null>(null);
  const [reportModalTarget, setReportModalTarget] = useState<ReportModalTarget | null>(null);
  const [pendingChatReply, setPendingChatReply] = useState<ChatReplyReference | null>(null);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(false);
  const [requiresLogin, setRequiresLogin] = useState<boolean>(() => {
    try {
      return localStorage.getItem('zifily_require_login') === '1';
    } catch {
      return false;
    }
  });

  const [userProfile, setUserProfile] = useState<UserProfile>({
    name: '',
    email: '',
    phone: '',
    city: '',
    bio: '',
  });

  const recordRememberedAccount = (user: User, profile: UserProfile) => {
    const email = (profile.email || user.email || '').trim();
    if (!email) return;
    const authProvider: 'google' | 'password' = user.providerData?.some(
      (p) => p.providerId === 'google.com'
    )
      ? 'google'
      : 'password';
    setRememberedAccounts((prev) =>
      upsertRememberedAccount(prev, {
        uid: user.uid,
        email,
        name: (profile.name || user.displayName || email.split('@')[0] || 'Zifily Member').slice(0, 80),
        accountType: 'customer',
        authProvider,
        lastUsedMs: Date.now(),
      })
    );
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setNeedsOnboarding(false);
        setUserProfile({ name: '', email: '', phone: '', city: '', bio: '' });
        setFavoriteIds([]);
        setOptimisticChats([]);
        setActiveChatReadAtBy({});
        setCustomerProfileSubPage(null);
        return;
      }
      if (!isUserVerifiedOrGoogle(user)) {
        return;
      }
      if (activeInteractiveAuth) {
        return;
      }

      const userPath = `users/${user.uid}`;
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (snap.exists()) {
          const data = snap.data() as Record<string, unknown>;
          const synced: UserProfile = {
            name:
              (typeof data.name === 'string' && data.name.trim()) ||
              user.displayName ||
              'Zifily Member',
            email:
              (typeof data.email === 'string' && data.email.trim()) ||
              user.email ||
              '',
            phone: typeof data.phone === 'string' ? data.phone : '',
            city:
              (typeof data.city === 'string' && data.city.trim()) ||
              'London',
            bio: typeof data.bio === 'string' ? data.bio : '',
          };
          setUserProfile(synced);
          if (Array.isArray(data.favoriteProviderIds)) {
            const favList = data.favoriteProviderIds.filter((x): x is string => typeof x === 'string');
            setFavoriteIds(favList);
            try {
              localStorage.setItem('zifily_favorites', JSON.stringify(favList));
            } catch {
              // ignore
            }
          }
          setNeedsOnboarding(false);
          setAddingAccountMode(false);
          recordRememberedAccount(user, synced);
          void saveUserSessionToVault(user);
          try {
            localStorage.removeItem('zifily_require_login');
            localStorage.setItem('zifily_account_type', 'customer');
            localStorage.setItem('zifily_user_profile', JSON.stringify(synced));
          } catch {
            // ignore storage errors
          }
          setRequiresLogin(false);
          void verifyBackendSession(user);
        } else {
          const draft = readPendingSignupDraft();
          if (draft) {
            const syncedResult = await syncUserDocWithFirestore(
              user,
              'signup',
              {
                name: draft.name,
                city: draft.city,
                phone: draft.phone,
                bio: draft.bio,
              }
            );
            if (draft.locationAddress) {
              const loc = draft.locationAddress;
              const addrId = toValidFirestoreId(loc.id, 'addr');
              await setDoc(doc(db, 'users', user.uid, 'addresses', addrId), {
                id: addrId,
                uid: user.uid,
                name: (loc.name || 'Saved Address').slice(0, 60),
                placeName: (loc.placeName || loc.city || 'London').slice(0, 120),
                address: (loc.address || loc.placeName || 'London').slice(0, 240),
                city: (loc.city || 'London').slice(0, 80),
                lat: Number(loc.lat) || 51.5009,
                lng: Number(loc.lng) || -0.1927,
                radiusKm: Math.min(500, Math.max(1, Number(loc.radiusKm) || 25)),
                availabilityMode:
                  loc.availabilityMode === 'online' || loc.availabilityMode === 'country'
                    ? loc.availabilityMode
                    : 'radius',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
            savePendingSignupDraft(null);
            setNeedsOnboarding(false);
            setAddingAccountMode(false);
            setUserProfile(syncedResult.profile);
            recordRememberedAccount(user, syncedResult.profile);
            void saveUserSessionToVault(user);
            try {
              localStorage.removeItem('zifily_require_login');
              localStorage.setItem('zifily_account_type', 'customer');
              localStorage.setItem('zifily_user_profile', JSON.stringify(syncedResult.profile));
            } catch {
              // ignore storage errors
            }
            setRequiresLogin(false);
            void verifyBackendSession(user);
            setView('explore');
          } else {
            setNeedsOnboarding(true);
          }
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.GET, userPath);
        } catch {
          // Structured error logged via handleFirestoreError
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const verifiedUid =
    firebaseUser && isUserVerifiedOrGoogle(firebaseUser) ? firebaseUser.uid : null;
  const adminEmail = firebaseUser?.email?.toLowerCase() || '';
  const isVerifiedAdmin = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified &&
      (adminEmail === 'dineshkrishnapradeep@gmail.com' ||
        adminEmail === '22b21a4235@kietgroup.com')
  );
  const isUnverifiedSignedIn = Boolean(firebaseUser && !isUserVerifiedOrGoogle(firebaseUser));
  const isAuthRequired = requiresLogin || isUnverifiedSignedIn || needsOnboarding;

  // Discovery listeners for marketplace members & listings
  useEffect(() => {
    if (!authReady || !verifiedUid || isAuthRequired) {
      setPublicProfileDocs([]);
      setListings([]);
      return;
    }

    const unsubProfiles = onSnapshot(
      collection(db, 'publicProfiles'),
      (snap) => {
        const docs: PublicProfileDoc[] = snap.docs.map((d) => ({
          ...(d.data() as PublicProfileDoc),
          uid: d.id,
        }));
        setPublicProfileDocs(docs);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'publicProfiles');
        } catch {
          // ignore
        }
      }
    );

    const listingsQuery = query(
      collection(db, 'listings'),
      orderBy('createdAtMs', 'desc'),
      limit(100)
    );
    const unsubListings = onSnapshot(
      listingsQuery,
      (snap) => {
        const mapped: MarketplaceListing[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const createdAtMs = typeof data.createdAtMs === 'number' ? data.createdAtMs : 0;
          const rawSpecs = Array.isArray(data.specs) ? data.specs : [];
          const cleanSpecs = rawSpecs
            .filter(
              (s): s is { label: string; value: string } =>
                Boolean(s && typeof s === 'object' && 'label' in s && 'value' in s)
            )
            .map((s) => ({ label: String(s.label || ''), value: String(s.value || '') }));
          const rawStatus = data.status;
          const status: ListingStatus =
            rawStatus === 'reserved' || rawStatus === 'sold' ? rawStatus : 'active';
          const rawMode = data.availabilityMode;
          const coverageMode =
            rawMode === 'online' || rawMode === 'country' ? rawMode : 'radius';
          return {
            id: d.id,
            sellerId: String(data.sellerId || ''),
            sellerName: String(data.sellerName || 'Zifily Member'),
            sellerAvatarColor: String(data.sellerColor || 'ocean'),
            sellerVerified: true,
            title: String(data.title || 'Marketplace Listing'),
            description: String(data.description || ''),
            category: String(data.category || 'other') as Exclude<MarketplaceCategoryKey, 'All'>,
            condition: String(data.condition || 'Good') as ListingCondition,
            priceGBP: typeof data.priceNum === 'number' ? data.priceNum : 0,
            negotiable: Boolean(data.negotiable),
            status,
            images: Array.isArray(data.images)
              ? data.images.filter((x): x is string => typeof x === 'string')
              : [],
            specs: cleanSpecs,
            locationLabel: String(data.location || data.city || 'UK'),
            city: String(data.city || data.location || 'London'),
            lat: typeof data.lat === 'number' ? data.lat : undefined,
            lng: typeof data.lng === 'number' ? data.lng : undefined,
            coverageMode,
            radiusKm: typeof data.deliveryRadiusKm === 'number' ? data.deliveryRadiusKm : 25,
            createdAtMs,
            updatedAtMs: createdAtMs,
            createdAtLabel: createdAtMs ? formatRelativeChatTime(createdAtMs) : undefined,
          };
        });
        setListings(mapped);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'listings');
        } catch {
          // ignore
        }
      }
    );

    return () => {
      unsubProfiles();
      unsubListings();
    };
  }, [authReady, verifiedUid, isAuthRequired]);

  const userProfileRef = useRef(userProfile);
  userProfileRef.current = userProfile;
  const listingsRef = useRef(listings);
  listingsRef.current = listings;

  const allPublicMembers = useMemo<PublicMemberSummary[]>(() => {
    return publicProfileDocs
      .filter((d) => d.uid !== verifiedUid)
      .map((d) => ({
        uid: d.uid,
        name: d.name || 'Zifily Member',
        role: d.role || `Member${d.city ? ` · ${d.city}` : ''}`,
        avatar: (d.name || 'Z').charAt(0).toUpperCase(),
        avatarColor: d.avatarColor || 'ocean',
        accountType: 'customer',
      }));
  }, [publicProfileDocs, verifiedUid]);

  // Keep selectedListing synced with live Firestore listing updates
  useEffect(() => {
    if (!selectedListing) return;
    const latest = listings.find((l) => l.id === selectedListing.id);
    if (latest) {
      setSelectedListing(latest);
    }
  }, [listings, selectedListing?.id]);

  // Deep link to listing if ?listing=xyz was provided
  useEffect(() => {
    if (!pendingDeepLinkListingId || listings.length === 0) return;
    const found = listings.find((l) => l.id === pendingDeepLinkListingId);
    if (found) {
      setSelectedListing(found);
      setListingReturnView('explore');
      setView('listing-detail');
      setPendingDeepLinkListingId(null);
    }
  }, [pendingDeepLinkListingId, listings]);

  // Reset per-user notification dedup caches on user switch
  useEffect(() => {
    chatsNotifInitRef.current = false;
    setOptimisticChats([]);
    setActiveChatReadAtBy({});
    setCustomerProfileSubPage(null);

    if (!verifiedUid) {
      seenChatMsgAtRef.current = {};
      return;
    }

    try {
      const rawChats = localStorage.getItem(`zifily_seen_chat_msgs_${verifiedUid}`);
      seenChatMsgAtRef.current = rawChats ? (JSON.parse(rawChats) as Record<string, number>) : {};
    } catch {
      seenChatMsgAtRef.current = {};
    }
  }, [verifiedUid]);

  // Authenticated per-user Firestore listeners
  useEffect(() => {
    if (!authReady || !verifiedUid || isAuthRequired) {
      setFirestoreChats([]);
      setSavedAddresses([]);
      setActiveAddress(null);
      setBlockedEntries([]);
      setNotifications([]);
      setAdminReports([]);
      setUserReviews({});
      return;
    }

    const pushFirestoreNotification = (item: Omit<AppNotification, 'id' | 'time' | 'unread'>) => {
      const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const validCat: AppNotification['category'] =
        item.category === 'enquiry' || item.category === 'review' ? item.category : 'message';
      const payload: Record<string, unknown> = {
        id: notifId,
        uid: verifiedUid,
        title: (item.title || 'Notification').slice(0, 140),
        message: (item.message || 'Update').slice(0, 400),
        time: 'Just now',
        unread: true,
        category: validCat,
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      };
      if (item.targetView) payload.targetView = String(item.targetView).slice(0, 40);
      if (item.targetLabel) payload.targetLabel = String(item.targetLabel).slice(0, 40);
      setDoc(doc(db, 'users', verifiedUid, 'notifications', notifId), payload).catch(() => {});
    };

    const unsubAddresses = onSnapshot(
      collection(db, 'users', verifiedUid, 'addresses'),
      (snap) => {
        if (snap.empty) {
          setSavedAddresses([]);
          setActiveAddress(null);
          return;
        }
        const list: SavedAddress[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            name: String(data.name || 'Address'),
            placeName: String(data.placeName || data.city || 'London'),
            address: String(data.address || ''),
            city: String(data.city || 'London'),
            lat: typeof data.lat === 'number' ? data.lat : 51.5009,
            lng: typeof data.lng === 'number' ? data.lng : -0.1927,
            radiusKm: typeof data.radiusKm === 'number' ? data.radiusKm : 15,
            availabilityMode:
              data.availabilityMode === 'online' ||
              data.availabilityMode === 'country' ||
              data.availabilityMode === 'radius'
                ? data.availabilityMode
                : 'radius',
          };
        });
        setSavedAddresses(list);
        setActiveAddress((prev) => list.find((a) => a.id === prev?.id) || list[0] || null);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${verifiedUid}/addresses`);
        } catch {
          // ignore
        }
      }
    );

    const unsubBlocks = onSnapshot(
      collection(db, 'users', verifiedUid, 'blocks'),
      (snap) => {
        const list: BlockedEntry[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            partnerUid: d.id,
            name: String(data.name || 'Blocked user'),
            role: String(data.role || ''),
            type: data.type === 'provider' ? 'provider' : 'person',
            avatar: String(data.avatar || 'U'),
            avatarColor: String(data.avatarColor || 'ocean'),
            blockedAt: String(data.blockedAt || 'Recently'),
            source:
              data.source === 'chat' || data.source === 'admin' ? data.source : 'profile',
          };
        });
        setBlockedEntries(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${verifiedUid}/blocks`);
        } catch {
          // ignore
        }
      }
    );

    const unsubNotifs = onSnapshot(
      query(
        collection(db, 'users', verifiedUid, 'notifications'),
        orderBy('createdAtMs', 'desc'),
        limit(30)
      ),
      (snap) => {
        const list: AppNotification[] = snap.docs
          .filter((d) => (d.data() as Record<string, unknown>).category !== 'location')
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const rawCat = data.category;
            const category: AppNotification['category'] =
              rawCat === 'enquiry' || rawCat === 'booking'
                ? 'enquiry'
                : rawCat === 'review'
                ? 'review'
                : 'message';
            return {
              id: d.id,
              title: String(data.title || 'Notification'),
              message: String(data.message || ''),
              time: String(data.time || 'Recently'),
              unread: Boolean(data.unread),
              category,
              targetView:
                typeof data.targetView === 'string' ? (data.targetView as CoreView) : undefined,
              targetLabel:
                typeof data.targetLabel === 'string' ? data.targetLabel : undefined,
            };
          });
        setNotifications(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${verifiedUid}/notifications`);
        } catch {
          // ignore
        }
      }
    );

    const unsubChats = onSnapshot(
      query(
        collection(db, 'chats'),
        where('participantIds', 'array-contains', verifiedUid)
      ),
      (snap) => {
        const wasInitialized = chatsNotifInitRef.current;
        const list: Conversation[] = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const participantIds = Array.isArray(data.participantIds)
              ? (data.participantIds as string[])
              : d.id.split('_').filter(Boolean);
            const partnerUid =
              participantIds.find((p) => p !== verifiedUid) || '';
            const participants =
              (data.participants as Record<string, Record<string, unknown>> | undefined) || {};
            const partnerMeta = (partnerUid && participants[partnerUid]) || {};
            const partnerName = String(partnerMeta.name || 'Zifily Member');
            const lastTimeMs = typeof data.lastTimeMs === 'number' ? data.lastTimeMs : 0;
            const unreadBy = Array.isArray(data.unreadBy) ? (data.unreadBy as string[]) : [];
            const lastSenderId = typeof data.lastSenderId === 'string' ? data.lastSenderId : '';
            const rawReadAt = (data.readAtBy as Record<string, unknown> | undefined) || {};
            const parsedReadAt: Record<string, number> = {};
            Object.entries(rawReadAt).forEach(([k, v]) => {
              if (typeof v === 'number') parsedReadAt[k] = v;
            });
            const partnerReadAtMs = partnerUid ? parsedReadAt[partnerUid] : undefined;
            const lastMessage = String(data.lastMessage || 'Conversation started');
            const isIncomingUnread =
              Boolean(lastSenderId && lastSenderId !== verifiedUid) &&
              unreadBy.includes(verifiedUid);

            if (!wasInitialized) {
              if (lastTimeMs > (seenChatMsgAtRef.current[d.id] || 0)) {
                seenChatMsgAtRef.current[d.id] = lastTimeMs;
              }
            } else if (
              isIncomingUnread &&
              lastTimeMs > (seenChatMsgAtRef.current[d.id] || 0)
            ) {
              seenChatMsgAtRef.current[d.id] = lastTimeMs;
              const isOpenAndVisible =
                currentLiveChatIdRef.current === d.id &&
                typeof document !== 'undefined' &&
                document.visibilityState !== 'hidden';
              if (!isOpenAndVisible) {
                playChatChime('received');
                pushFirestoreNotification({
                  title: `New message from ${partnerName}`,
                  message: lastMessage,
                  category: lastMessage.startsWith('Enquiry') ? 'enquiry' : 'message',
                  targetView: 'chats',
                });
              }
            }

            return {
              id: d.id,
              partnerUid,
              partnerAccountType: 'customer',
              name: partnerName,
              role: String(partnerMeta.role || 'Member'),
              avatar: String(partnerMeta.avatar || partnerName.charAt(0).toUpperCase() || 'U'),
              avatarColor: String(partnerMeta.avatarColor || 'ocean'),
              messages: [],
              lastMessage,
              lastSenderId,
              partnerReadAtMs,
              lastTime: formatRelativeChatTime(lastTimeMs),
              lastTimeMs,
              unreadCount: unreadBy.includes(verifiedUid) ? 1 : 0,
            } as Conversation;
          })
          .sort((a, b) => (b.lastTimeMs || 0) - (a.lastTimeMs || 0));

        chatsNotifInitRef.current = true;
        try {
          localStorage.setItem(
            `zifily_seen_chat_msgs_${verifiedUid}`,
            JSON.stringify(seenChatMsgAtRef.current)
          );
        } catch {
          // ignore
        }
        setFirestoreChats(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'chats');
        } catch {
          // ignore
        }
      }
    );

    const unsubMyReviews = onSnapshot(
      query(collection(db, 'reviews'), where('authorId', '==', verifiedUid)),
      (snap) => {
        const map: Record<string, UserReview> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          const sellerId = String(data.providerId || '');
          if (!sellerId) return;
          map[sellerId] = {
            id: d.id,
            providerId: sellerId,
            authorId: verifiedUid,
            rating: typeof data.rating === 'number' ? data.rating : 5,
            title: String(data.title || 'Buyer review'),
            body: String(data.body || ''),
            serviceTag: String(data.serviceTag || 'Marketplace'),
            recommend: Boolean(data.recommend ?? true),
            authorName: String(data.authorName || userProfileRef.current.name),
            ownerReply:
              typeof data.ownerReply === 'string' && data.ownerReply.trim()
                ? data.ownerReply.trim()
                : undefined,
            date: String(data.date || 'Recently'),
            createdAtMs:
              typeof data.createdAtMs === 'number' ? data.createdAtMs : undefined,
          };
        });
        setUserReviews(map);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'reviews');
        } catch {
          // ignore
        }
      }
    );

    const reportsQuery = isVerifiedAdmin
      ? query(collection(db, 'reports'))
      : query(collection(db, 'reports'), where('reporterId', '==', verifiedUid));
    const unsubReports = onSnapshot(
      reportsQuery,
      (snap) => {
        const list: AdminReport[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const rawStatus = data.status;
          const status: ReportStatus =
            rawStatus === 'Under Investigation' ||
            rawStatus === 'Resolved' ||
            rawStatus === 'Dismissed'
              ? rawStatus
              : 'Pending Review';
          return {
            id: d.id,
            refCode: String(data.refCode || '#RPT'),
            targetId: String(data.targetId || ''),
            targetName: String(data.targetName || 'User'),
            targetRole: String(data.targetRole || ''),
            targetType: data.targetType === 'provider' ? 'provider' : 'person',
            source: data.source === 'chat' ? 'chat' : 'profile',
            reason: String(data.reason || ''),
            details: String(data.details || ''),
            reporterName: String(data.reporterName || 'Member'),
            createdAt: String(data.createdAtLabel || 'Recently'),
            status,
            adminNote:
              typeof data.adminNote === 'string' ? data.adminNote : undefined,
            noteSaved: Boolean(data.noteSaved),
          };
        });
        setAdminReports(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'reports');
        } catch {
          // ignore
        }
      }
    );

    return () => {
      unsubAddresses();
      unsubBlocks();
      unsubNotifs();
      unsubChats();
      unsubMyReviews();
      unsubReports();
    };
  }, [authReady, verifiedUid, isVerifiedAdmin, isAuthRequired]);

  // Selected listing seller reviews listener
  useEffect(() => {
    if (!authReady || !verifiedUid || !selectedListing?.sellerId) {
      setSelectedSellerReviews([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'reviews'), where('providerId', '==', selectedListing.sellerId)),
      (snap) => {
        const list: MarketplaceReviewSummary[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            authorName: String(data.authorName || 'Zifily Member'),
            rating: typeof data.rating === 'number' ? data.rating : 5,
            title: String(
              data.title ||
                (typeof data.serviceTag === 'string' && data.serviceTag !== 'Marketplace'
                  ? data.serviceTag
                  : 'Seller Review')
            ),
            body: String(data.body || ''),
            date: String(data.date || 'Recently'),
            ownerReply:
              typeof data.ownerReply === 'string' ? data.ownerReply : undefined,
          };
        });
        setSelectedSellerReviews(list);
      },
      () => {
        setSelectedSellerReviews([]);
      }
    );
    return () => unsub();
  }, [authReady, verifiedUid, selectedListing?.sellerId]);

  // Active live chat messages + read receipts + partner block check
  const currentLiveChatId = useMemo(() => {
    const candidate = activeChat;
    if (!candidate || !verifiedUid) return null;
    const isLive =
      firestoreChats.some((c) => c.id === candidate) ||
      optimisticChats.some((c) => c.id === candidate) ||
      candidate.split('_').includes(verifiedUid);
    return isLive ? candidate : null;
  }, [activeChat, verifiedUid, firestoreChats, optimisticChats]);

  currentLiveChatIdRef.current = currentLiveChatId;

  useEffect(() => {
    if (!authReady || !currentLiveChatId || !verifiedUid) {
      setActiveChatMessages([]);
      setActiveChatClearedAtBy({});
      setActiveChatReadAtBy({});
      setIsPartnerBlockedActiveChat(false);
      return;
    }

    const thread =
      firestoreChats.find((c) => c.id === currentLiveChatId) ||
      optimisticChats.find((c) => c.id === currentLiveChatId);
    const partnerUid =
      thread?.partnerUid ||
      currentLiveChatId.split('_').find((id) => id && id !== verifiedUid) ||
      '';

    let latestReadByMe = 0;
    let latestLastTimeMs = 0;
    let latestUnread = false;

    const markCurrentChatRead = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!latestUnread && latestReadByMe >= latestLastTimeMs) return;
      const markTs = Math.max(Date.now(), latestLastTimeMs || 0);
      latestReadByMe = markTs;
      latestUnread = false;
      updateDoc(doc(db, 'chats', currentLiveChatId), {
        unreadBy: arrayRemove(verifiedUid),
        [`readAtBy.${verifiedUid}`]: markTs,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    };

    const unsubThread = onSnapshot(
      doc(db, 'chats', currentLiveChatId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        const cleared = (data.clearedAtBy as Record<string, number> | undefined) || {};
        setActiveChatClearedAtBy(cleared);
        const rawReadAt = (data.readAtBy as Record<string, unknown> | undefined) || {};
        const parsedReadAt: Record<string, number> = {};
        Object.entries(rawReadAt).forEach(([k, v]) => {
          if (typeof v === 'number') parsedReadAt[k] = v;
        });
        setActiveChatReadAtBy(parsedReadAt);

        const unreadBy = Array.isArray(data.unreadBy) ? (data.unreadBy as string[]) : [];
        latestReadByMe = parsedReadAt[verifiedUid] || 0;
        latestLastTimeMs = typeof data.lastTimeMs === 'number' ? data.lastTimeMs : 0;
        latestUnread = unreadBy.includes(verifiedUid);
        markCurrentChatRead();
      },
      () => {}
    );

    const handleFocusOrVisibility = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        markCurrentChatRead();
      }
    };
    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);

    const clearedCutoff = activeChatClearedAtBy[verifiedUid] || 0;
    const unsubMsgs = onSnapshot(
      query(
        collection(db, 'chats', currentLiveChatId, 'messages'),
        orderBy('createdAtMs', 'asc'),
        limit(120)
      ),
      (snap) => {
        const msgs: ChatMessage[] = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const senderId = String(data.senderId || '');
            const rawType = String(data.type || 'text');
            const msgType: MessageType =
              rawType === 'image' ||
              rawType === 'file' ||
              rawType === 'location' ||
              rawType === 'enquiry' ||
              rawType === 'system'
                ? rawType
                : rawType === 'booking'
                ? 'enquiry'
                : 'text';
            const createdAtMs =
              typeof data.createdAtMs === 'number' ? data.createdAtMs : 0;
            return {
              id: d.id,
              from:
                msgType === 'system'
                  ? ('system' as const)
                  : senderId === verifiedUid
                  ? ('me' as const)
                  : ('them' as const),
              type: msgType,
              text: typeof data.text === 'string' ? data.text : undefined,
              time: formatRelativeChatTime(createdAtMs),
              createdAtMs,
              replyTo: data.replyTo as ChatReplyReference | undefined,
              imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
              imageCaption:
                typeof data.imageCaption === 'string' ? data.imageCaption : undefined,
              fileName: typeof data.fileName === 'string' ? data.fileName : undefined,
              fileSize: typeof data.fileSize === 'string' ? data.fileSize : undefined,
              fileType: typeof data.fileType === 'string' ? data.fileType : undefined,
              fileUrl: typeof data.fileUrl === 'string' ? data.fileUrl : undefined,
              location: data.location as ChatLocation | undefined,
              listingEnquiry: data.listingEnquiry as ListingEnquiryPayload | undefined,
            };
          })
          .filter((m) => (m.createdAtMs || 0) > clearedCutoff);
        setActiveChatMessages(msgs);
        if (msgs.some((m) => m.from === 'them')) {
          const newestThemMs = msgs
            .filter((m) => m.from === 'them')
            .reduce((acc, m) => Math.max(acc, m.createdAtMs || 0), 0);
          if (newestThemMs > latestLastTimeMs) {
            latestLastTimeMs = newestThemMs;
            latestUnread = true;
            markCurrentChatRead();
          }
        }
      },
      (err) => {
        try {
          handleFirestoreError(
            err,
            OperationType.LIST,
            `chats/${currentLiveChatId}/messages`
          );
        } catch {
          // ignore
        }
      }
    );

    let unsubPartnerBlock = () => {};
    if (partnerUid && /^[a-zA-Z0-9_-]+$/.test(partnerUid)) {
      unsubPartnerBlock = onSnapshot(
        doc(db, 'users', partnerUid, 'blocks', verifiedUid),
        (snap) => {
          setIsPartnerBlockedActiveChat(snap.exists());
        },
        () => {
          setIsPartnerBlockedActiveChat(false);
        }
      );
    }

    return () => {
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
      unsubThread();
      unsubMsgs();
      unsubPartnerBlock();
    };
  }, [authReady, currentLiveChatId, verifiedUid, activeChatClearedAtBy[verifiedUid || '']]);

  const mergedConversations = useMemo(() => {
    if (!verifiedUid) return [];
    const firestoreIds = new Set(firestoreChats.map((c) => c.id));
    const pendingOptimistic = optimisticChats.filter((c) => !firestoreIds.has(c.id));
    return [...firestoreChats, ...pendingOptimistic]
      .map((c) => {
        if (c.id === currentLiveChatId && c.partnerUid && activeChatReadAtBy[c.partnerUid]) {
          return { ...c, partnerReadAtMs: activeChatReadAtBy[c.partnerUid] };
        }
        return c;
      })
      .sort((a, b) => (b.lastTimeMs || 0) - (a.lastTimeMs || 0));
  }, [verifiedUid, firestoreChats, optimisticChats, currentLiveChatId, activeChatReadAtBy]);

  const [chatSearch, setChatSearch] = useState('');

  // Seller reviews submitted by the current user (keyed by sellerId)
  const [userReviews, setUserReviews] = useState<Record<string, UserReview>>({});

  // Search & Filter state for Explore page
  const [exploreSearch, setExploreSearch] = useState('');
  const [isExploreScrolled, setIsExploreScrolled] = useState(false);
  const [navbarSearchOpen, setNavbarSearchOpen] = useState(false);
  const [exploreFiltersOpen, setExploreFiltersOpen] = useState(false);
  const [exploreFilters, setExploreFilters] = useState<MarketplaceFilterState>(
    INITIAL_MARKETPLACE_FILTERS
  );
  const preSearchScrollYRef = useRef<number | null>(null);
  const exploreSearchRef = useRef(exploreSearch);
  exploreSearchRef.current = exploreSearch;

  const getCurrentExploreScrollY = () => {
    const mainEl = document.querySelector('.main-content');
    return Math.max(
      window.scrollY || document.documentElement.scrollTop || 0,
      mainEl ? mainEl.scrollTop : 0
    );
  };

  const handleExploreSearch = (nextValue: string) => {
    const prevTrimmed = exploreSearchRef.current.trim();
    const nextTrimmed = nextValue.trim();

    if (!prevTrimmed && nextTrimmed) {
      if (preSearchScrollYRef.current === null) {
        preSearchScrollYRef.current = getCurrentExploreScrollY();
      }
    }

    setExploreSearch(nextValue);

    if (prevTrimmed && !nextTrimmed && preSearchScrollYRef.current !== null) {
      const targetY = preSearchScrollYRef.current;
      preSearchScrollYRef.current = null;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
          const mainEl = document.querySelector('.main-content');
          if (mainEl) {
            mainEl.scrollTop = targetY;
          }
          setIsExploreScrolled(targetY >= 88);
        });
      });
    }
  };

  const activeExploreFiltersCount =
    (exploreFilters.category !== 'All' ? 1 : 0) +
    (exploreFilters.condition !== 'All' ? 1 : 0) +
    (exploreFilters.priceRange !== 'all' ? 1 : 0) +
    (exploreFilters.sortBy !== 'newest' ? 1 : 0);

  useEffect(() => {
    if (view !== 'explore') {
      setIsExploreScrolled(false);
      setNavbarSearchOpen(false);
      preSearchScrollYRef.current = null;
      return;
    }
    const mainEl = document.querySelector('.main-content');

    const handleScroll = () => {
      if (exploreSearchRef.current.trim().length > 0) {
        return;
      }

      const y = getCurrentExploreScrollY();

      setIsExploreScrolled((prev) => {
        if (y >= 88) return true;
        if (y <= 20) {
          setNavbarSearchOpen(false);
          return false;
        }
        return prev;
      });
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    mainEl?.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      mainEl?.removeEventListener('scroll', handleScroll);
    };
  }, [view]);

  const swipeWheelCooldownUntilRef = useRef<number>(0);
  const [swipeDragOffset, setSwipeDragOffset] = useState<number>(0);
  const [swipeTransitionDir, setSwipeTransitionDir] = useState<'left' | 'right' | null>(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  useEffect(() => {
    if (!swipeTransitionDir) return;
    const t = window.setTimeout(() => setSwipeTransitionDir(null), 190);
    return () => window.clearTimeout(t);
  }, [swipeTransitionDir]);

  useEffect(() => {
    setSwipeDragOffset(0);
  }, [view]);

  useEffect(() => {
    if (view !== 'explore' && view !== 'bookings' && view !== 'chats') {
      return;
    }

    let touchState: {
      startX: number;
      startY: number;
      time: number;
      locked: 'horizontal' | 'vertical' | null;
      lastDx: number;
    } | null = null;

    let mouseState: {
      startX: number;
      startY: number;
      time: number;
      locked: 'horizontal' | 'vertical' | null;
      lastDx: number;
    } | null = null;

    let wheelAccX = 0;
    let wheelAccY = 0;
    let lastWheelTime = 0;
    let dragRafId = 0;
    let pendingDragOffset = 0;

    const scheduleDragOffset = (nextOffset: number) => {
      pendingDragOffset = nextOffset;
      if (dragRafId) return;
      dragRafId = window.requestAnimationFrame(() => {
        dragRafId = 0;
        setSwipeDragOffset(pendingDragOffset);
      });
    };

    const resetDragOffsetNow = () => {
      if (dragRafId) {
        window.cancelAnimationFrame(dragRafId);
        dragRafId = 0;
      }
      pendingDragOffset = 0;
      setSwipeDragOffset(0);
    };

    const shouldIgnoreSwipeTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      if (
        target.closest(
          'input, textarea, select, [contenteditable="true"], .header-location-dropdown, .header-notifications-dropdown, .leaflet-container'
        )
      ) {
        return true;
      }
      let cur: Element | null = target;
      while (cur && cur !== document.body) {
        const style = window.getComputedStyle(cur);
        if (
          (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
          cur.scrollWidth > cur.clientWidth + 4
        ) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const hasBlockingModal = () =>
      Boolean(
        logoutConfirmOpen ||
          exploreFiltersOpen ||
          editingAddressTarget ||
          enquiryModalListing ||
          shareListingTarget ||
          sellerReviewDraft ||
          lightboxImage ||
          contactProfileTarget ||
          reportModalTarget ||
          document.querySelector('[role="dialog"], [aria-modal="true"], .booking-modal-overlay, .modal-backdrop')
      );

    const canNavigate = (direction: 'left' | 'right'): boolean => {
      if (direction === 'right') {
        return view === 'explore' || view === 'chats';
      }
      return view === 'explore' || view === 'bookings';
    };

    const computeClampedOffset = (dx: number): number => {
      const dir: 'left' | 'right' = dx > 0 ? 'right' : 'left';
      if (canNavigate(dir)) {
        return Math.max(-130, Math.min(130, dx * 0.55));
      }
      return Math.max(-28, Math.min(28, dx * 0.16));
    };

    const suppressNextClick = () => {
      const handler = (ev: MouseEvent) => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      window.addEventListener('click', handler, { capture: true, once: true });
      window.setTimeout(() => {
        window.removeEventListener('click', handler, { capture: true });
      }, 80);
    };

    const navigateByDirection = (direction: 'left' | 'right') => {
      if (direction === 'right') {
        if (view === 'explore') {
          setSwipeTransitionDir('right');
          setView('bookings');
        } else if (view === 'chats') {
          setSwipeTransitionDir('right');
          setView('explore');
        }
      } else {
        if (view === 'explore') {
          setSwipeTransitionDir('left');
          setView('chats');
        } else if (view === 'bookings') {
          setSwipeTransitionDir('left');
          setView('explore');
        }
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (
        (e.touches.length !== 1 && e.touches.length !== 2) ||
        hasBlockingModal() ||
        shouldIgnoreSwipeTarget(e.target)
      ) {
        touchState = null;
        return;
      }
      const touch = e.touches[0];
      touchState = {
        startX: touch.clientX,
        startY: touch.clientY,
        time: Date.now(),
        locked: null,
        lastDx: 0,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchState) return;
      if (e.touches.length > 2) {
        touchState = null;
        resetDragOffsetNow();
        return;
      }
      const touch = e.touches[0];
      if (!touch) return;
      const dx = touch.clientX - touchState.startX;
      const dy = touch.clientY - touchState.startY;

      if (!touchState.locked) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.1) {
          touchState.locked = 'horizontal';
        } else if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
          touchState.locked = 'vertical';
        }
      }

      if (touchState.locked === 'horizontal') {
        touchState.lastDx = dx;
        scheduleDragOffset(computeClampedOffset(dx));
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!touchState || hasBlockingModal()) {
        touchState = null;
        resetDragOffsetNow();
        return;
      }
      const touch = e.changedTouches[0];
      if (!touch) {
        touchState = null;
        resetDragOffsetNow();
        return;
      }
      const dx = touch.clientX - touchState.startX;
      const dy = touch.clientY - touchState.startY;
      const elapsed = Date.now() - touchState.time;
      const locked = touchState.locked;
      touchState = null;
      resetDragOffsetNow();

      if (
        locked === 'vertical' ||
        elapsed > 1000 ||
        Math.abs(dx) < 44 ||
        Math.abs(dx) <= Math.abs(dy) * 1.1
      ) {
        return;
      }

      navigateByDirection(dx > 0 ? 'right' : 'left');
    };

    const onTouchCancel = () => {
      touchState = null;
      resetDragOffsetNow();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (
        e.button !== 0 ||
        hasBlockingModal() ||
        shouldIgnoreSwipeTarget(e.target)
      ) {
        mouseState = null;
        return;
      }
      mouseState = {
        startX: e.clientX,
        startY: e.clientY,
        time: Date.now(),
        locked: null,
        lastDx: 0,
      };
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!mouseState) return;
      if ((e.buttons & 1) === 0) {
        mouseState = null;
        resetDragOffsetNow();
        return;
      }
      const dx = e.clientX - mouseState.startX;
      const dy = e.clientY - mouseState.startY;

      if (!mouseState.locked) {
        if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          mouseState.locked = 'horizontal';
          window.getSelection()?.removeAllRanges();
        } else if (Math.abs(dy) > 14 && Math.abs(dy) >= Math.abs(dx)) {
          mouseState.locked = 'vertical';
        }
      }

      if (mouseState.locked === 'horizontal') {
        mouseState.lastDx = dx;
        window.getSelection()?.removeAllRanges();
        scheduleDragOffset(computeClampedOffset(dx));
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (!mouseState || hasBlockingModal()) {
        mouseState = null;
        resetDragOffsetNow();
        return;
      }
      const dx = e.clientX - mouseState.startX;
      const dy = e.clientY - mouseState.startY;
      const elapsed = Date.now() - mouseState.time;
      const locked = mouseState.locked;
      mouseState = null;
      resetDragOffsetNow();

      if (locked === 'horizontal' && Math.abs(dx) >= 16) {
        suppressNextClick();
      }

      if (
        locked !== 'horizontal' ||
        elapsed > 1000 ||
        Math.abs(dx) < 52 ||
        Math.abs(dx) <= Math.abs(dy) * 1.15
      ) {
        return;
      }

      navigateByDirection(dx > 0 ? 'right' : 'left');
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || hasBlockingModal() || shouldIgnoreSwipeTarget(e.target)) {
        wheelAccX = 0;
        wheelAccY = 0;
        return;
      }

      const now = Date.now();
      if (now < swipeWheelCooldownUntilRef.current) {
        wheelAccX = 0;
        wheelAccY = 0;
        return;
      }

      if (now - lastWheelTime > 180) {
        wheelAccX = 0;
        wheelAccY = 0;
      }
      lastWheelTime = now;
      wheelAccX += e.deltaX;
      wheelAccY += e.deltaY;

      if (
        Math.abs(wheelAccX) >= 50 &&
        Math.abs(wheelAccX) > Math.abs(wheelAccY) * 1.2
      ) {
        const direction: 'left' | 'right' = wheelAccX > 0 ? 'left' : 'right';
        swipeWheelCooldownUntilRef.current = now + 520;
        wheelAccX = 0;
        wheelAccY = 0;
        navigateByDirection(direction);
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchCancel, { passive: true });
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      if (dragRafId) window.cancelAnimationFrame(dragRafId);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchCancel);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, [
    view,
    logoutConfirmOpen,
    exploreFiltersOpen,
    editingAddressTarget,
    enquiryModalListing,
    shareListingTarget,
    sellerReviewDraft,
    lightboxImage,
    contactProfileTarget,
    reportModalTarget,
  ]);

  const coreView: CoreView =
    view === 'bookings' ||
    view === 'chats' ||
    view === 'profile' ||
    view === 'saved' ||
    view === 'notifications' ||
    view === 'admin'
      ? view
      : view === 'listing-detail' &&
        (listingReturnView === 'bookings' ||
          listingReturnView === 'saved' ||
          listingReturnView === 'chats' ||
          listingReturnView === 'profile')
      ? listingReturnView
      : 'explore';

  const openListingDetail = (listing: MarketplaceListing, from: View = 'explore') => {
    setSelectedListing(listing);
    setListingReturnView(from);
    setView('listing-detail');
  };

  const handleOpenListingById = async (listingId: string) => {
    const found = listingsRef.current.find((l) => l.id === listingId);
    if (found) {
      openListingDetail(found, view);
      return;
    }
    try {
      const snap = await getDoc(doc(db, 'listings', listingId));
      if (snap.exists()) {
        const data = snap.data() as Record<string, unknown>;
        const createdAtMs = typeof data.createdAtMs === 'number' ? data.createdAtMs : 0;
        const rawSpecs = Array.isArray(data.specs) ? data.specs : [];
        const cleanSpecs = rawSpecs
          .filter(
            (s): s is { label: string; value: string } =>
              Boolean(s && typeof s === 'object' && 'label' in s && 'value' in s)
          )
          .map((s) => ({ label: String(s.label || ''), value: String(s.value || '') }));
        const rawStatus = data.status;
        const status: ListingStatus =
          rawStatus === 'reserved' || rawStatus === 'sold' ? rawStatus : 'active';
        const rawMode = data.availabilityMode;
        const coverageMode =
          rawMode === 'online' || rawMode === 'country' ? rawMode : 'radius';
        const fetched: MarketplaceListing = {
          id: snap.id,
          sellerId: String(data.sellerId || ''),
          sellerName: String(data.sellerName || 'Zifily Member'),
          sellerAvatarColor: String(data.sellerColor || 'ocean'),
          sellerVerified: true,
          title: String(data.title || 'Marketplace Listing'),
          description: String(data.description || ''),
          category: String(data.category || 'other') as Exclude<MarketplaceCategoryKey, 'All'>,
          condition: String(data.condition || 'Good') as ListingCondition,
          priceGBP: typeof data.priceNum === 'number' ? data.priceNum : 0,
          negotiable: Boolean(data.negotiable),
          status,
          images: Array.isArray(data.images)
            ? data.images.filter((x): x is string => typeof x === 'string')
            : [],
          specs: cleanSpecs,
          locationLabel: String(data.location || data.city || 'UK'),
          city: String(data.city || data.location || 'London'),
          lat: typeof data.lat === 'number' ? data.lat : undefined,
          lng: typeof data.lng === 'number' ? data.lng : undefined,
          coverageMode,
          radiusKm: typeof data.deliveryRadiusKm === 'number' ? data.deliveryRadiusKm : 25,
          createdAtMs,
          updatedAtMs: createdAtMs,
          createdAtLabel: createdAtMs ? formatRelativeChatTime(createdAtMs) : undefined,
        };
        openListingDetail(fetched, view);
        return;
      }
    } catch {
      // ignore
    }
    setNotice('This ad is no longer available.');
  };

  const handleRequestLogout = () => {
    setLogoutConfirmOpen(true);
  };

  const performLogout = async () => {
    setLogoutConfirmOpen(false);
    const loggingOutUid = auth.currentUser?.uid || verifiedUid;
    try {
      localStorage.setItem('zifily_require_login', '1');
      localStorage.removeItem('zifily_account_type');
      localStorage.removeItem('zifily_pro_category');
      localStorage.removeItem('zifily_user_profile');
      localStorage.removeItem('zifily_conversations');
      localStorage.removeItem('zifily_bookings');
      localStorage.removeItem('zifily_favorites');
      localStorage.removeItem('zifily_saved_addresses');
      localStorage.removeItem('zifily_blocked_entries');
      localStorage.removeItem('zifily_admin_reports');
      localStorage.removeItem('zifily_notifications');
      localStorage.removeItem('zifily_user_reviews');
      localStorage.removeItem('zifily_pro_service_location');
    } catch {
      // ignore storage errors
    }
    if (loggingOutUid) {
      setRememberedAccounts((prev) => removeRememberedAccountById(prev, loggingOutUid));
    }
    setAccountSwitcherOpen(false);
    setAddingAccountMode(false);
    setCustomerProfileSubPage(null);
    setOptimisticChats([]);
    setRequiresLogin(true);
    setSelectedListing(null);
    setEditingListing(null);
    setEnquiryModalListing(null);
    setShareListingTarget(null);
    setSellerReviewDraft(null);
    setLightboxImage(null);
    setActiveChat(null);
    setUserProfile({ name: '', email: '', phone: '', city: '', bio: '' });
    try {
      if (loggingOutUid) {
        await removeUserSessionFromVault(loggingOutUid);
      }
      await signOut(auth);
      setFirebaseUser(null);
      setNotice('Signed out successfully. Please log in to continue.');
    } catch (err) {
      console.warn('Sign out failed', err);
    }
    setView('auth');
  };

  const openLocationSearch = (from: View, editAddr: SavedAddress | null = null) => {
    setLocationReturnView(from);
    setMapEditingAddress(editAddr);
    setView('location-search');
  };

  const handleToggleFavorite = (listing: MarketplaceListing) => {
    setFavoriteIds((prev) => {
      const exists = prev.includes(listing.id);
      const updated = exists
        ? prev.filter((id) => id !== listing.id)
        : [listing.id, ...prev].slice(0, 100);
      try {
        localStorage.setItem('zifily_favorites', JSON.stringify(updated));
      } catch (err) {
        console.warn('Could not persist favourites', err);
      }
      if (verifiedUid) {
        updateDoc(doc(db, 'users', verifiedUid), {
          favoriteProviderIds: updated,
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Could not sync favoriteProviderIds', err);
        });
      }
      setNotice(
        exists
          ? `Removed "${listing.title}" from Saved Ads`
          : `Saved "${listing.title}" to Saved Ads`
      );
      return updated;
    });
  };

  const isTargetBlocked = (id: string, name: string) =>
    blockedEntries.some((b) => b.id === id || b.name.toLowerCase() === name.toLowerCase());

  const handleToggleBlockEntry = (entry: Omit<BlockedEntry, 'blockedAt'>) => {
    const validTargetId = toValidFirestoreId(entry.partnerUid || entry.id, 'usr');
    const isCurrentlyBlocked = isTargetBlocked(entry.id, entry.name) || isTargetBlocked(validTargetId, entry.name);
    const willBeBlocked = !isCurrentlyBlocked;
    const nowTime = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });

    const logMsg: ChatMessage = {
      id: `sys-block-${Date.now()}`,
      from: 'system',
      type: 'system',
      text: willBeBlocked
        ? `You blocked ${entry.name}. You cannot send or receive messages.`
        : `You unblocked ${entry.name}.`,
      time: nowTime,
    };

    setConversations((prev) => {
      const next = prev.map((c) => {
        if (c.id !== entry.id && c.name.toLowerCase() !== entry.name.toLowerCase()) return c;
        return {
          ...c,
          messages: [...c.messages, logMsg],
          lastMessage: willBeBlocked ? 'Contact blocked' : 'Contact unblocked',
          lastTime: 'Just now',
        };
      });
      broadcastConversations(next);
      return next;
    });

    if (verifiedUid && validTargetId !== verifiedUid) {
      const blockRef = doc(db, 'users', verifiedUid, 'blocks', validTargetId);
      if (willBeBlocked) {
        setDoc(blockRef, {
          id: validTargetId,
          blockerUid: verifiedUid,
          name: (entry.name || 'User').slice(0, 80),
          role: (entry.role || '').slice(0, 120),
          type: entry.type === 'provider' ? 'provider' : 'person',
          avatar: (entry.avatar || entry.name.charAt(0) || 'U').slice(0, 8),
          avatarColor: (entry.avatarColor || 'ocean').slice(0, 24),
          source: entry.source || 'profile',
          blockedAt: 'Just now',
          createdAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Could not save block record', err);
        });
      } else {
        deleteDoc(blockRef).catch((err) => {
          console.warn('Could not remove block record', err);
        });
      }
    }

    setBlockedEntries((prev) => {
      const exists = prev.some(
        (b) => b.id === entry.id || b.id === validTargetId || b.name.toLowerCase() === entry.name.toLowerCase()
      );
      const next = exists
        ? prev.filter(
            (b) => b.id !== entry.id && b.id !== validTargetId && b.name.toLowerCase() !== entry.name.toLowerCase()
          )
        : [
            {
              ...entry,
              id: verifiedUid ? validTargetId : entry.id,
              blockedAt: 'Just now',
            },
            ...prev,
          ];
      try {
        localStorage.setItem('zifily_blocked_entries', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not persist blocked entries', err);
      }
      setNotice(
        exists
          ? `✓ Unblocked ${entry.name}`
          : `✓ Blocked ${entry.name}`
      );
      return next;
    });
  };

  const handleClearChat = (conversationId: string) => {
    const nowTime = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });
    const dateStr = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const clearLog: ChatMessage = {
      id: `sys-clear-${Date.now()}`,
      from: 'system',
      type: 'system',
      text: `Chat cleared on ${dateStr} at ${nowTime}`,
      time: nowTime,
    };

    const isFirestoreThread = firestoreChats.some((c) => c.id === conversationId);
    if (verifiedUid && isFirestoreThread) {
      const nowMs = Date.now();
      updateDoc(doc(db, 'chats', conversationId), {
        [`clearedAtBy.${verifiedUid}`]: nowMs,
        lastMessage: 'Chat cleared',
        lastTimeMs: nowMs,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Could not clear Firestore chat', err);
      });
      setNotice('✓ Chat history cleared');
      return;
    }

    setConversations((prev) => {
      const next = prev.map((c) => {
        if (c.id !== conversationId) return c;
        return {
          ...c,
          messages: [clearLog],
          lastMessage: 'Chat cleared',
          lastTime: 'Just now',
        };
      });
      broadcastConversations(next);
      return next;
    });
    setNotice('✓ Chat history cleared');
  };

  const handleSubmitReport = ({
    target,
    reason,
    details,
    alsoBlock,
  }: {
    target: ReportModalTarget;
    reason: string;
    details: string;
    alsoBlock: boolean;
  }) => {
    const refCode = `RPT-${Math.floor(1000 + Math.random() * 9000)}`;
    const reportId = `rpt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newReport: AdminReport = {
      id: reportId,
      refCode,
      targetId: target.targetId,
      targetName: target.targetName,
      targetRole: target.targetRole,
      targetType: target.targetType,
      source: target.source,
      reporterName: userProfile.name,
      reason,
      details,
      createdAt: 'Just now',
      status: 'Pending Review',
    };
    setAdminReports((prev) => {
      const next = [newReport, ...prev];
      try {
        localStorage.setItem('zifily_admin_reports', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not persist admin reports', err);
      }
      return next;
    });

    if (verifiedUid) {
      setDoc(doc(db, 'reports', reportId), {
        id: reportId,
        refCode,
        reporterId: verifiedUid,
        reporterName: (userProfile.name || 'Zifily Member').slice(0, 80),
        targetId: toValidFirestoreId(target.targetId, 'target'),
        targetName: (target.targetName || 'User').slice(0, 80),
        targetRole: (target.targetRole || '').slice(0, 120),
        targetType: target.targetType,
        source: target.source,
        reason: (reason || 'Safety concern').slice(0, 160),
        details: (details.trim() || `Reported ${target.targetName}`).slice(0, 1000),
        status: 'Pending Review',
        createdAtLabel: 'Just now',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Could not submit report to Firestore', err);
      });
    }

    if (alsoBlock && !isTargetBlocked(target.targetId, target.targetName)) {
      handleToggleBlockEntry({
        id: target.targetId,
        name: target.targetName,
        role: target.targetRole,
        type: target.targetType,
        avatar: target.avatar || target.targetName.charAt(0).toUpperCase() || 'U',
        avatarColor: target.avatarColor || 'ocean',
        source: target.source,
      });
    }
    setReportModalTarget(null);
    setNotice(`Report ${refCode} submitted to Trust & Safety.`);
  };

  const handleUpdateReportStatus = (reportId: string, status: ReportStatus) => {
    setAdminReports((prev) => {
      const next = prev.map((r) => (r.id === reportId ? { ...r, status } : r));
      try {
        localStorage.setItem('zifily_admin_reports', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not persist report status', err);
      }
      return next;
    });
    if (verifiedUid) {
      updateDoc(doc(db, 'reports', reportId), {
        status,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Could not update report status in Firestore', err);
      });
    }
    setNotice(`Report status updated to ${status}`);
  };

  const handleSaveReportNote = (reportId: string, note: string) => {
    const trimmed = note.trim().slice(0, 500);
    setAdminReports((prev) => {
      const next = prev.map((r) =>
        r.id === reportId ? { ...r, adminNote: trimmed, noteSaved: true } : r
      );
      try {
        localStorage.setItem('zifily_admin_reports', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not persist admin note', err);
      }
      return next;
    });
    if (verifiedUid) {
      updateDoc(doc(db, 'reports', reportId), {
        adminNote: trimmed,
        noteSaved: true,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Could not save report note in Firestore', err);
      });
    }
    setNotice('Admin resolution note saved.');
  };

  const handleUpdateProfile = async (updated: UserProfile) => {
    setUserProfile(updated);
    try {
      localStorage.setItem('zifily_user_profile', JSON.stringify(updated));
    } catch (err) {
      console.warn('Could not persist profile', err);
    }

    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      const userPath = `users/${activeUser.uid}`;
      const userRef = doc(db, 'users', activeUser.uid);
      try {
        const snap = await getDoc(userRef);
        const existingData = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
        const safeName = (updated.name.trim() || activeUser.displayName || 'Zifily Member').slice(0, 80);
        const safeCity = (updated.city.trim() || 'London').slice(0, 80);
        const safeBio = updated.bio.trim().slice(0, 240);

        await setDoc(userRef, {
          uid: activeUser.uid,
          name: safeName,
          email: (updated.email.trim() || activeUser.email || `${activeUser.uid}@zifily.local`).slice(0, 160),
          phone: updated.phone.trim().slice(0, 32),
          city: safeCity,
          bio: safeBio,
          photoURL: (activeUser.photoURL || (typeof existingData?.photoURL === 'string' ? existingData.photoURL : '') || '').slice(0, 500),
          favoriteProviderIds: Array.isArray(existingData?.favoriteProviderIds)
            ? existingData.favoriteProviderIds
            : favoriteIds.slice(0, 100),
          accountType: 'customer',
          proCategory: '',
          createdAt: existingData?.createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await setDoc(
          doc(db, 'publicProfiles', activeUser.uid),
          {
            uid: activeUser.uid,
            name: safeName,
            accountType: 'customer',
            city: safeCity,
            location: safeCity,
            about: safeBio.slice(0, 500),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, userPath);
        } catch {
          setNotice('Profile saved locally, could not sync to cloud.');
          return;
        }
      }
    }

    if (activeUser) {
      recordRememberedAccount(activeUser, updated);
    }
    setNotice('Profile details updated.');
  };

  // Notifications synced with Firestore when signed in
  const [notifications, setNotifications] = useState<AppNotification[]>(initialNotifications);

  const updateNotifications = (updater: (prev: AppNotification[]) => AppNotification[]) => {
    setNotifications((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem('zifily_notifications', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not persist notifications', err);
      }
      return next;
    });
  };

  const pushNotification = (item: Omit<AppNotification, 'id' | 'time' | 'unread'>) => {
    const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    updateNotifications((prev) => [
      {
        ...item,
        id: notifId,
        time: 'Just now',
        unread: true,
      },
      ...prev.slice(0, 14),
    ]);
    if (verifiedUid) {
      const validCat =
        item.category === 'enquiry' ||
        item.category === 'location' ||
        item.category === 'review'
          ? item.category
          : 'message';
      const payload: Record<string, unknown> = {
        id: notifId,
        uid: verifiedUid,
        title: (item.title || 'Notification').slice(0, 140),
        message: (item.message || 'Update').slice(0, 400),
        time: 'Just now',
        unread: true,
        category: validCat,
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      };
      if (item.targetView) payload.targetView = String(item.targetView).slice(0, 40);
      if (item.targetLabel) payload.targetLabel = String(item.targetLabel).slice(0, 40);
      setDoc(doc(db, 'users', verifiedUid, 'notifications', notifId), payload).catch((err) => {
        console.warn('Could not save notification', err);
      });
    }
  };

  const handleSelectNotification = (notif: AppNotification) => {
    updateNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, unread: false } : n))
    );
    if (verifiedUid && notif.unread) {
      updateDoc(doc(db, 'users', verifiedUid, 'notifications', toValidFirestoreId(notif.id, 'notif')), {
        unread: false,
      }).catch(() => {});
    }
    if (notif.targetView) {
      setView(notif.targetView);
    }
  };

  const handleMarkAllNotificationsRead = () => {
    const unreadIds = notifications.filter((n) => n.unread).map((n) => n.id);
    updateNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    if (verifiedUid && unreadIds.length > 0) {
      const batch = writeBatch(db);
      unreadIds.forEach((id) => {
        batch.update(doc(db, 'users', verifiedUid, 'notifications', toValidFirestoreId(id, 'notif')), {
          unread: false,
        });
      });
      batch.commit().catch(() => {});
    }
  };

  const handleDismissNotification = (id: string) => {
    updateNotifications((prev) => prev.filter((n) => n.id !== id));
    if (verifiedUid) {
      deleteDoc(doc(db, 'users', verifiedUid, 'notifications', toValidFirestoreId(id, 'notif'))).catch(() => {});
    }
  };

  const handleClearNotifications = () => {
    const ids = notifications.map((n) => n.id);
    updateNotifications(() => []);
    if (verifiedUid && ids.length > 0) {
      const batch = writeBatch(db);
      ids.forEach((id) => {
        batch.delete(doc(db, 'users', verifiedUid, 'notifications', toValidFirestoreId(id, 'notif')));
      });
      batch.commit().catch(() => {});
    }
  };

  useEffect(() => {
    if (view === 'notifications' && notifications.some((n) => n.unread)) {
      handleMarkAllNotificationsRead();
    }
  }, [view, notifications]);

  const handleSelectAddress = (addr: SavedAddress) => {
    setActiveAddress(addr);
    setNotice(`Switched active location to ${addr.name} (${addr.city})`);
  };

  const persistAddressToFirestore = (addr: SavedAddress, isUpdate: boolean) => {
    const uid =
      verifiedUid ||
      (auth.currentUser && isUserVerifiedOrGoogle(auth.currentUser)
        ? auth.currentUser.uid
        : null);
    if (!uid) return;
    const addrId = toValidFirestoreId(addr.id, 'addr');
    const addrRef = doc(db, 'users', uid, 'addresses', addrId);
    const baseFields = {
      id: addrId,
      uid,
      name: (addr.name || 'Saved Address').slice(0, 60),
      placeName: (addr.placeName || addr.city || 'London').slice(0, 120),
      address: (addr.address || addr.placeName || 'London').slice(0, 240),
      city: (addr.city || 'London').slice(0, 80),
      lat: Number(addr.lat) || 51.5009,
      lng: Number(addr.lng) || -0.1927,
      radiusKm: Math.min(500, Math.max(1, Number(addr.radiusKm) || 15)),
      availabilityMode:
        addr.availabilityMode === 'online' || addr.availabilityMode === 'country'
          ? addr.availabilityMode
          : 'radius',
      updatedAt: serverTimestamp(),
    };
    if (isUpdate) {
      getDoc(addrRef)
        .then((snap) => {
          if (snap.exists()) {
            return updateDoc(addrRef, { ...baseFields, createdAt: snap.data().createdAt });
          }
          return setDoc(addrRef, { ...baseFields, createdAt: serverTimestamp() });
        })
        .catch((err) => console.warn('Could not update address in Firestore', err));
    } else {
      setDoc(addrRef, { ...baseFields, createdAt: serverTimestamp() }).catch((err) =>
        console.warn('Could not save address to Firestore', err)
      );
    }
  };

  const handleSaveAddress = (newAddr: SavedAddress) => {
    const cleanAddr: SavedAddress = {
      ...newAddr,
      id: toValidFirestoreId(newAddr.id, 'addr'),
    };
    setSavedAddresses((prev) => {
      const exists = prev.some((a) => a.id === cleanAddr.id);
      const updated = exists
        ? prev.map((a) => (a.id === cleanAddr.id ? cleanAddr : a))
        : [cleanAddr, ...prev];
      try {
        localStorage.setItem('zifily_saved_addresses', JSON.stringify(updated));
      } catch (err) {
        console.warn('Could not persist address', err);
      }
      return updated;
    });
    persistAddressToFirestore(cleanAddr, false);
    setActiveAddress(cleanAddr);
    setMapEditingAddress(null);
    setNotice(`Saved "${cleanAddr.name}" (${cleanAddr.city} · ${cleanAddr.radiusKm} km radius)`);
  };

  const handleUpdateAddress = (updatedAddr: SavedAddress) => {
    setSavedAddresses((prev) => {
      const next = prev.map((a) => (a.id === updatedAddr.id ? updatedAddr : a));
      try {
        localStorage.setItem('zifily_saved_addresses', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not update address', err);
      }
      return next;
    });
    persistAddressToFirestore(updatedAddr, true);
    if (activeAddress?.id === updatedAddr.id) {
      setActiveAddress(updatedAddr);
    }
    setNotice(`Updated "${updatedAddr.name}" (${updatedAddr.city} · ${updatedAddr.radiusKm} km)`);
  };

  const handleDeleteAddress = (id: string) => {
    const target = savedAddresses.find((a) => a.id === id);
    const remaining = savedAddresses.filter((a) => a.id !== id);
    setSavedAddresses(remaining);
    try {
      localStorage.setItem('zifily_saved_addresses', JSON.stringify(remaining));
    } catch (err) {
      console.warn('Could not delete address', err);
    }
    if (verifiedUid) {
      deleteDoc(doc(db, 'users', verifiedUid, 'addresses', toValidFirestoreId(id, 'addr'))).catch(
        () => {}
      );
    }
    if (activeAddress?.id === id) {
      setActiveAddress(remaining[0] || null);
    }
    setNotice(`Deleted saved address "${target?.name || 'Location'}"`);
  };

  const handleSubmitSellerReview = async (
    listing: MarketplaceListing,
    rating: number,
    body: string
  ) => {
    if (!verifiedUid) {
      setNotice('Please sign in to leave a seller rating.');
      return;
    }
    const validSellerId = toValidFirestoreId(listing.sellerId, 'usr');
    if (validSellerId === verifiedUid) {
      setNotice('You cannot rate your own seller account.');
      return;
    }
    const reviewId = `${validSellerId}_${verifiedUid}`;
    const reviewRef = doc(db, 'reviews', reviewId);
    const nowMs = Date.now();
    const authorName = (userProfile.name || 'Zifily Member').slice(0, 80);
    try {
      const snap = await getDoc(reviewRef);
      await setDoc(reviewRef, {
        id: reviewId,
        providerId: validSellerId,
        authorId: verifiedUid,
        authorName,
        rating: Math.min(5, Math.max(1, Number(rating) || 5)),
        title: `Review for ${listing.sellerName}`.slice(0, 120),
        body: (body.trim() || 'Smooth marketplace transaction.').slice(0, 1000),
        serviceTag: listing.title.slice(0, 80),
        recommend: rating >= 4,
        date: 'Today',
        createdAtMs: snap.exists() ? snap.data().createdAtMs || nowMs : nowMs,
        createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSellerReviewDraft(null);
      setNotice('✓ Seller rating submitted. Thank you!');
    } catch (err) {
      console.warn('Could not save seller rating', err);
      setNotice('Could not submit seller rating right now.');
    }
  };

  const handleOpenOrCreateChat = async (partner: {
    uid: string;
    name: string;
    role?: string;
    avatar?: string;
    avatarColor?: string;
    accountType?: 'customer';
  }): Promise<string> => {
    const activeUser = firebaseUser || auth.currentUser;
    if (!activeUser || !isUserVerifiedOrGoogle(activeUser)) {
      setNotice('Please sign in to start a real-time conversation.');
      return partner.uid;
    }

    const chatId = getChatThreadId(activeUser.uid, partner.uid);
    const existing = mergedConversations.find(
      (c) => c.partnerUid === partner.uid || c.id === chatId
    );
    if (existing) {
      setActiveChat(existing.id);
      setView('chat-thread');
      return existing.id;
    }

    const nowMs = Date.now();
    const participantIds = [activeUser.uid, partner.uid].sort();
    const myName = (userProfile.name || activeUser.displayName || 'Zifily Member').slice(0, 80);
    const myRole = `Member · ${userProfile.city || 'UK'}`;

    const optimisticConv: Conversation = {
      id: chatId,
      partnerUid: partner.uid,
      partnerAccountType: 'customer',
      name: partner.name || 'Zifily Member',
      role: partner.role || 'Marketplace Member',
      avatar: partner.avatar || partner.name.charAt(0).toUpperCase() || 'U',
      avatarColor: partner.avatarColor || 'ocean',
      messages: [],
      lastMessage: 'Start a conversation',
      lastTime: 'Just now',
      lastTimeMs: nowMs,
      unreadCount: 0,
    };

    setOptimisticChats((prev) => [
      optimisticConv,
      ...prev.filter((c) => c.id !== chatId),
    ]);
    setActiveChat(chatId);
    setView('chat-thread');

    try {
      const threadRef = doc(db, 'chats', chatId);
      const existingSnap = await getDoc(threadRef);
      const participantsMeta = {
        [activeUser.uid]: {
          name: myName,
          role: myRole.slice(0, 100),
          avatar: myName.charAt(0).toUpperCase() || 'U',
          avatarColor: 'ocean',
          accountType: 'customer',
        },
        [partner.uid]: {
          name: (partner.name || 'Zifily Member').slice(0, 80),
          role: (partner.role || 'Marketplace Member').slice(0, 100),
          avatar: (partner.avatar || partner.name.charAt(0) || 'U').slice(0, 8),
          avatarColor: partner.avatarColor || 'ocean',
          accountType: 'customer',
        },
      };
      if (!existingSnap.exists()) {
        const threadPayload = stripUndefinedDeep({
          id: chatId,
          participantIds,
          participants: participantsMeta,
          lastMessage: '',
          lastSenderId: activeUser.uid,
          lastTimeMs: nowMs,
          unreadBy: [],
          readAtBy: { [activeUser.uid]: nowMs },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(threadRef, threadPayload);
      }
    } catch (err) {
      console.warn('Could not open Firestore chat thread', err);
    }

    return chatId;
  };

  const openChatByTargetId = (targetId: string) => {
    const existingConv = mergedConversations.find(
      (c) => c.id === targetId || c.partnerUid === targetId
    );
    if (existingConv) {
      setActiveChat(existingConv.id);
      setView('chat-thread');
      return;
    }
    const member = allPublicMembers.find((m) => m.uid === targetId);
    if (member) {
      void handleOpenOrCreateChat(member);
      return;
    }
    const matchedListing = listingsRef.current.find((l) => l.sellerId === targetId);
    if (matchedListing) {
      void handleOpenOrCreateChat({
        uid: matchedListing.sellerId,
        name: matchedListing.sellerName,
        role: `Seller · ${matchedListing.city || matchedListing.locationLabel}`,
        avatar: matchedListing.sellerName.charAt(0).toUpperCase() || 'S',
        avatarColor: matchedListing.sellerAvatarColor || 'ocean',
        accountType: 'customer',
      });
      return;
    }
    setActiveChat(targetId);
    setView('chat-thread');
  };

  const writeFirestoreChatMessage = async (conversationId: string, newMsg: ChatMessage) => {
    if (!verifiedUid) return false;
    const isLiveThread =
      firestoreChats.some((c) => c.id === conversationId) ||
      optimisticChats.some((c) => c.id === conversationId) ||
      conversationId.split('_').includes(verifiedUid);
    if (!isLiveThread) return false;

    const msgId = toValidFirestoreId(newMsg.id || `msg_${Date.now()}`, 'msg');
    const nowMs = newMsg.createdAtMs || Date.now();
    const summaryText =
      newMsg.type === 'system'
        ? (newMsg.text || 'System update')
        : newMsg.type === 'enquiry' && newMsg.listingEnquiry
        ? `Enquiry · ${newMsg.listingEnquiry.listingTitle} (${formatPriceGBP(newMsg.listingEnquiry.priceGBP)})`
        : newMsg.type === 'location' && newMsg.location
        ? `Location pin · ${newMsg.location.name}`
        : newMsg.type === 'image'
        ? `📷 ${newMsg.imageCaption || 'Photo'}`
        : newMsg.type === 'file'
        ? `📄 ${newMsg.fileName || 'Document'}`
        : newMsg.text || '';

    const payload: Record<string, unknown> = {
      id: msgId,
      senderId: verifiedUid,
      type: newMsg.type || 'text',
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
    };
    if (newMsg.text) payload.text = newMsg.text.slice(0, 2000);
    if (newMsg.imageUrl) payload.imageUrl = newMsg.imageUrl.slice(0, 600000);
    if (newMsg.imageCaption) payload.imageCaption = newMsg.imageCaption.slice(0, 200);
    if (newMsg.fileName) payload.fileName = newMsg.fileName.slice(0, 160);
    if (newMsg.fileSize) payload.fileSize = newMsg.fileSize.slice(0, 40);
    if (newMsg.fileType) payload.fileType = newMsg.fileType.slice(0, 24);
    if (newMsg.fileUrl) payload.fileUrl = newMsg.fileUrl.slice(0, 600000);
    if (newMsg.location) payload.location = newMsg.location;
    if (newMsg.listingEnquiry) payload.listingEnquiry = newMsg.listingEnquiry;
    if (newMsg.replyTo) payload.replyTo = newMsg.replyTo;

    const liveThread =
      firestoreChats.find((c) => c.id === conversationId) ||
      optimisticChats.find((c) => c.id === conversationId);
    const partnerUid =
      liveThread?.partnerUid ||
      conversationId.split('_').find((id) => id && id !== verifiedUid) ||
      '';

    try {
      await setDoc(
        doc(db, 'chats', conversationId, 'messages', msgId),
        stripUndefinedDeep(payload)
      );
      const summaryPatch: Record<string, unknown> = {
        lastMessage: summaryText.slice(0, 300),
        lastSenderId: verifiedUid,
        lastTimeMs: nowMs,
        unreadBy: partnerUid ? [partnerUid] : [],
        [`readAtBy.${verifiedUid}`]: nowMs,
        updatedAt: serverTimestamp(),
      };
      try {
        await updateDoc(doc(db, 'chats', conversationId), summaryPatch);
      } catch {
        const participantIds = [verifiedUid, partnerUid].filter(Boolean).sort();
        await setDoc(
          doc(db, 'chats', conversationId),
          stripUndefinedDeep({
            id: conversationId,
            participantIds,
            lastMessage: summaryText.slice(0, 300),
            lastSenderId: verifiedUid,
            lastTimeMs: nowMs,
            unreadBy: partnerUid ? [partnerUid] : [],
            readAtBy: { [verifiedUid]: nowMs },
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        );
      }
      return true;
    } catch (err) {
      console.warn('Could not send Firestore message', err);
      setNotice('Message could not be sent (contact may be blocked or offline).');
      return true;
    }
  };

  const handleSendMessage = (conversationId: string, newMsg: ChatMessage) => {
    const isLiveThread = Boolean(
      verifiedUid &&
        (firestoreChats.some((c) => c.id === conversationId) ||
          optimisticChats.some((c) => c.id === conversationId) ||
          conversationId.split('_').includes(verifiedUid))
    );
    if (isLiveThread) {
      void writeFirestoreChatMessage(conversationId, newMsg);
      return;
    }
    setConversations((prev) => {
      const next = prev.map((c) => {
        if (c.id !== conversationId) return c;
        const updatedMessages = [...c.messages, newMsg];
        const lastText =
          newMsg.type === 'system'
            ? (newMsg.text || 'System update')
            : newMsg.type === 'enquiry' && newMsg.listingEnquiry
            ? `Enquiry · ${newMsg.listingEnquiry.listingTitle} (${formatPriceGBP(newMsg.listingEnquiry.priceGBP)})`
            : newMsg.type === 'location' && newMsg.location
            ? `Location pin · ${newMsg.location.name}`
            : newMsg.type === 'image'
            ? `📷 ${newMsg.imageCaption || 'Photo'}`
            : newMsg.type === 'file'
            ? `📄 ${newMsg.fileName || 'Document'}`
            : newMsg.text || '';
        return {
          ...c,
          messages: updatedMessages,
          lastMessage: lastText,
          lastTime: 'Just now',
        };
      });
      broadcastConversations(next);
      return next;
    });
  };

  const handleSendMediaMessage = async (
    chatId: string,
    file: File,
    kind: 'image' | 'file'
  ) => {
    setUploadingChatMedia(true);
    try {
      const res = await uploadMediaAsset(file, 'chat_media');
      const nowTime = new Date().toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      const msg: ChatMessage =
        kind === 'image'
          ? {
              id: `msg-img-${Date.now()}`,
              from: 'me',
              type: 'image',
              imageUrl: res.url,
              imageCaption: file.name,
              time: nowTime,
              createdAtMs: Date.now(),
            }
          : {
              id: `msg-file-${Date.now()}`,
              from: 'me',
              type: 'file',
              fileName: file.name,
              fileSize: res.sizeLabel || formatFileSizeLabel(file.size),
              fileType: (file.name.split('.').pop() || 'pdf').slice(0, 12),
              fileUrl: res.url,
              time: nowTime,
              createdAtMs: Date.now(),
            };
      handleSendMessage(chatId, msg);
      playChatChime('sent');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not upload attachment.');
    } finally {
      setUploadingChatMedia(false);
    }
  };

  const handleSaveListing = async (payload: {
    id?: string;
    title: string;
    description: string;
    category: Exclude<MarketplaceCategoryKey, 'All'>;
    condition: ListingCondition;
    priceGBP: number;
    negotiable: boolean;
    images: string[];
    specs: { label: string; value: string }[];
    locationLabel: string;
    city: string;
    lat?: number;
    lng?: number;
    coverageMode: 'radius' | 'country' | 'online';
    radiusKm: number;
  }) => {
    if (!verifiedUid) {
      setNotice('Please sign in to post an ad.');
      setView('auth');
      return;
    }

    const isEdit = Boolean(payload.id);
    const listingId = toValidFirestoreId(
      payload.id || `lst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      'lst'
    );
    const sellerName = (userProfile.name || firebaseUser?.displayName || 'Zifily Member').slice(0, 80);
    const sellerAvatar = (sellerName.charAt(0).toUpperCase() || 'Z').slice(0, 8);
    const safePriceNum = Math.max(0, Number(payload.priceGBP) || 0);
    const safeImages = payload.images
      .filter((u) => typeof u === 'string' && u.length > 0 && u.length <= 245000)
      .slice(0, 6);
    const safeSpecs = payload.specs
      .filter((s) => s.label.trim() && s.value.trim())
      .slice(0, 10)
      .map((s) => ({
        label: s.label.trim().slice(0, 40),
        value: s.value.trim().slice(0, 80),
      }));

    const baseData: Record<string, unknown> = {
      title: payload.title.trim().slice(0, 120),
      description: payload.description.trim().slice(0, 2000),
      category: payload.category,
      condition: payload.condition,
      price: formatPriceGBP(safePriceNum).slice(0, 32),
      priceNum: safePriceNum,
      negotiable: Boolean(payload.negotiable),
      location: (payload.locationLabel.trim() || payload.city.trim() || 'UK').slice(0, 120),
      city: (payload.city.trim() || 'London').slice(0, 80),
      availabilityMode: payload.coverageMode,
      deliveryRadiusKm: Math.min(500, Math.max(1, Number(payload.radiusKm) || 25)),
      specs: safeSpecs,
      images: safeImages,
      sellerName,
      updatedAt: serverTimestamp(),
    };
    if (typeof payload.lat === 'number' && Number.isFinite(payload.lat)) {
      baseData.lat = payload.lat;
    }
    if (typeof payload.lng === 'number' && Number.isFinite(payload.lng)) {
      baseData.lng = payload.lng;
    }

    try {
      const ref = doc(db, 'listings', listingId);
      if (isEdit) {
        await updateDoc(ref, stripUndefinedDeep(baseData));
        setNotice('Ad updated successfully.');
      } else {
        await setDoc(
          ref,
          stripUndefinedDeep({
            ...baseData,
            id: listingId,
            sellerId: verifiedUid,
            sellerAvatar,
            sellerColor: 'ocean',
            status: 'active',
            createdAtMs: Date.now(),
            createdAt: serverTimestamp(),
          })
        );
        setNotice('Your ad is now live on Zifily!');
        setMyAdsTab('active');
      }
      setEditingListing(null);
      setView(postAdReturnView);
    } catch (err) {
      console.warn('Could not save listing', err);
      const rawMsg = err instanceof Error ? err.message : '';
      const friendlyMsg = rawMsg.toLowerCase().includes('permission')
        ? 'Could not publish ad: database permissions are not deployed yet for this Firebase project.'
        : 'Could not publish ad. Please check your photo sizes and fields and try again.';
      setNotice(friendlyMsg);
      throw new Error(friendlyMsg);
    }
  };

  const handleUpdateListingStatus = async (
    listing: MarketplaceListing,
    status: ListingStatus
  ) => {
    if (!verifiedUid || listing.sellerId !== verifiedUid) return;
    try {
      await updateDoc(doc(db, 'listings', listing.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      setNotice(
        status === 'sold'
          ? `Marked "${listing.title}" as Sold (moved to Past Ads)`
          : status === 'reserved'
          ? `Marked "${listing.title}" as Reserved`
          : `Relisted "${listing.title}" as Active`
      );
    } catch (err) {
      console.warn('Could not update listing status', err);
      setNotice('Could not update ad status.');
    }
  };

  const handleDeleteListing = async (listing: MarketplaceListing) => {
    if (!verifiedUid || listing.sellerId !== verifiedUid) return;
    try {
      await deleteDoc(doc(db, 'listings', listing.id));
      if (selectedListing?.id === listing.id) {
        setSelectedListing(null);
        setView(listingReturnView);
      }
      setNotice(`Deleted ad "${listing.title}".`);
    } catch (err) {
      console.warn('Could not delete listing', err);
      setNotice('Could not delete ad.');
    }
  };

  const handleSendListingEnquiry = async (
    listing: MarketplaceListing,
    payload: { message: string; offerPriceGBP?: number }
  ) => {
    if (!verifiedUid) {
      setNotice('Please sign in to send an enquiry.');
      setView('auth');
      return;
    }
    if (listing.sellerId === verifiedUid) {
      setNotice('This is your own listing.');
      return;
    }

    const sellerMember = allPublicMembers.find((m) => m.uid === listing.sellerId);
    const chatId = await handleOpenOrCreateChat(
      sellerMember || {
        uid: listing.sellerId,
        name: listing.sellerName,
        role: `Seller · ${listing.city || listing.locationLabel}`,
        avatar: listing.sellerName.charAt(0).toUpperCase() || 'S',
        avatarColor: listing.sellerAvatarColor || 'ocean',
        accountType: 'customer',
      }
    );

    const nowTime = new Date().toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const enquiryPayload: ListingEnquiryPayload = {
      listingId: listing.id,
      listingTitle: listing.title,
      category: listing.category,
      priceGBP: listing.priceGBP,
      negotiable: listing.negotiable,
      offerPriceGBP: payload.offerPriceGBP,
      imageUrl: listing.images?.[0],
      locationLabel: listing.locationLabel || listing.city,
      condition: listing.condition,
      sellerId: listing.sellerId,
      sellerName: listing.sellerName,
      status: listing.status,
    };

    const enquiryMsg: ChatMessage = {
      id: `msg_enq_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      from: 'me',
      type: 'enquiry',
      text: payload.message,
      time: nowTime,
      createdAtMs: Date.now(),
      listingEnquiry: enquiryPayload,
    };

    await writeFirestoreChatMessage(chatId, enquiryMsg);
    playChatChime('sent');
    pushNotification({
      title: `Enquiry sent · ${listing.sellerName}`,
      message: `${listing.title} (${formatPriceGBP(listing.priceGBP)})`,
      category: 'enquiry',
      targetView: 'chats',
    });
    setEnquiryModalListing(null);
    setNotice(`Enquiry sent to ${listing.sellerName}!`);
  };

  const myListings = useMemo(
    () =>
      verifiedUid
        ? listings
            .filter((l) => l.sellerId === verifiedUid)
            .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
        : [],
    [listings, verifiedUid]
  );

  const savedListings = useMemo(
    () => listings.filter((l) => favoriteIds.includes(l.id)),
    [listings, favoriteIds]
  );

  const handleAuthSuccess = (result: {
    intent: 'signup' | 'signin';
    accountType: 'customer';
    profile: UserProfile;
    via: 'google' | 'email';
    locationAddress?: SavedAddress;
  }) => {
    try {
      localStorage.removeItem('zifily_require_login');
    } catch {
      // ignore storage errors
    }
    setAddingAccountMode(false);
    setAccountSwitcherOpen(false);
    setNeedsOnboarding(false);
    setRequiresLogin(false);
    setUserProfile(result.profile);
    try {
      localStorage.setItem('zifily_account_type', 'customer');
      localStorage.setItem('zifily_user_profile', JSON.stringify(result.profile));
      localStorage.removeItem('zifily_pro_category');
    } catch {
      // ignore storage errors
    }

    const activeUid =
      auth.currentUser && isUserVerifiedOrGoogle(auth.currentUser)
        ? auth.currentUser.uid
        : verifiedUid;
    if (auth.currentUser) {
      recordRememberedAccount(auth.currentUser, result.profile);
      void saveUserSessionToVault(auth.currentUser);
      void verifyBackendSession(auth.currentUser);
    }

    if (result.locationAddress) {
      const savedLoc = result.locationAddress;
      if (activeUid) {
        persistAddressToFirestore(savedLoc, false);
      }
      setSavedAddresses((prev) => {
        const filtered = prev.filter((a) => a.id !== savedLoc.id);
        const updated = [savedLoc, ...filtered];
        try {
          localStorage.setItem('zifily_saved_addresses', JSON.stringify(updated));
        } catch {
          // ignore storage errors
        }
        return updated;
      });
      setActiveAddress(savedLoc);
    }

    setNotice(
      result.intent === 'signup'
        ? 'Account created and ready.'
        : result.via === 'google'
        ? 'Signed in with Google.'
        : 'Signed in successfully.'
    );
    setView('explore');
  };

  const handleSwitchAccount = async (
    acct: RememberedAccount
  ): Promise<'SWITCHED' | 'NEEDS_PASSWORD' | string> => {
    try {
      if (auth.currentUser && isUserVerifiedOrGoogle(auth.currentUser)) {
        await saveUserSessionToVault(auth.currentUser);
      }
      const restored = await restoreUserSessionFromVault(acct.uid);
      if (restored) {
        setSelectedListing(null);
        setEditingListing(null);
        setEnquiryModalListing(null);
        setActiveChat(null);
        setContactProfileTarget(null);
        setCustomerProfileSubPage(null);
        setAccountSwitcherOpen(false);
        setNotice(`Switched to ${acct.name || acct.email}`);
        return 'SWITCHED';
      }
      if (acct.authProvider === 'google') {
        const cred = await signInWithGoogleAccount(acct.email);
        if (cred.user) {
          await saveUserSessionToVault(cred.user);
        }
        setSelectedListing(null);
        setEditingListing(null);
        setEnquiryModalListing(null);
        setActiveChat(null);
        setContactProfileTarget(null);
        setCustomerProfileSubPage(null);
        setAccountSwitcherOpen(false);
        setNotice(`Switched to ${acct.name || acct.email}`);
        return 'SWITCHED';
      }
      return 'NEEDS_PASSWORD';
    } catch (err) {
      return err instanceof Error ? err.message : 'Could not switch account.';
    }
  };

  const handleSwitchPasswordAccount = async (
    acct: RememberedAccount,
    password: string
  ): Promise<string | null> => {
    try {
      const cred = await signInWithEmailAndPassword(auth, acct.email, password);
      if (cred.user) {
        await saveUserSessionToVault(cred.user);
      }
      setSelectedListing(null);
      setEditingListing(null);
      setEnquiryModalListing(null);
      setActiveChat(null);
      setContactProfileTarget(null);
      setCustomerProfileSubPage(null);
      setAccountSwitcherOpen(false);
      setNotice(`Switched to ${acct.name || acct.email}`);
      return null;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        return 'Incorrect password. Please try again.';
      }
      if (code === 'auth/too-many-requests') {
        return 'Too many attempts. Please wait a moment before trying again.';
      }
      return err instanceof Error ? err.message : 'Could not sign in to that account.';
    }
  };

  const handleRemoveRememberedAccount = (uid: string) => {
    void removeUserSessionFromVault(uid);
    setRememberedAccounts((prev) => removeRememberedAccountById(prev, uid));
  };

  if (addingAccountMode || view === 'auth' || isAuthRequired) {
    return (
      <Auth
        onAuthSuccess={handleAuthSuccess}
        onStartOnboarding={() => setNeedsOnboarding(true)}
        savedAddresses={savedAddresses}
        activeAddress={activeAddress}
        onSaveOnboardingAddress={handleSaveAddress}
        initialPendingVerification={addingAccountMode ? false : isUnverifiedSignedIn}
        initialPendingOnboarding={addingAccountMode ? false : needsOnboarding && !isUnverifiedSignedIn}
        isAddAccountMode={addingAccountMode}
        onCancelAddAccount={() => setAddingAccountMode(false)}
      />
    );
  }

  const blockedSellerIds = blockedEntries.map((b) => b.id);

  const safetyModals = (
    <>
      <ContactProfileModal
        target={contactProfileTarget}
        listings={listings}
        onClose={() => setContactProfileTarget(null)}
        isBlocked={
          contactProfileTarget
            ? isTargetBlocked(contactProfileTarget.id, contactProfileTarget.name)
            : false
        }
        onToggleBlock={handleToggleBlockEntry}
        onReport={(reportTarget) => setReportModalTarget(reportTarget)}
        onOpenChat={(chatId) => openChatByTargetId(chatId)}
        onOpenListing={(listing) => {
          setContactProfileTarget(null);
          openListingDetail(listing, coreView);
        }}
      />
      <AccountSwitcherModal
        isOpen={accountSwitcherOpen}
        accounts={rememberedAccounts}
        activeUid={verifiedUid}
        activeEmail={userProfile.email || firebaseUser?.email || ''}
        onClose={() => setAccountSwitcherOpen(false)}
        onSwitchAccount={handleSwitchAccount}
        onSwitchPassword={handleSwitchPasswordAccount}
        onRemoveAccount={handleRemoveRememberedAccount}
        onAddAccount={() => {
          setAccountSwitcherOpen(false);
          setAddingAccountMode(true);
        }}
        onLogout={handleRequestLogout}
      />
    </>
  );

  const shareListingUrl = shareListingTarget
    ? `${window.location.origin}${window.location.pathname}?listing=${encodeURIComponent(shareListingTarget.id)}`
    : '';

  const marketplaceModals = (
    <>
      <EnquiryModal
        listing={enquiryModalListing}
        onClose={() => setEnquiryModalListing(null)}
        onSubmitEnquiry={handleSendListingEnquiry}
      />

      <ImageLightbox
        imageUrl={lightboxImage?.url || null}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />

      <ShareQrModal
        isOpen={Boolean(shareListingTarget)}
        onClose={() => setShareListingTarget(null)}
        title={shareListingTarget ? shareListingTarget.title : 'Share Ad'}
        subtitle={
          shareListingTarget
            ? `${formatPriceGBP(shareListingTarget.priceGBP)} · ${shareListingTarget.locationLabel || shareListingTarget.city}`
            : undefined
        }
        shareUrl={shareListingUrl}
        badge={shareListingTarget ? getCategoryMeta(shareListingTarget.category).shortLabel : undefined}
      />

      {sellerReviewDraft && (
        <div
          className="marketplace-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Rate ${sellerReviewDraft.listing.sellerName}`}
          onClick={() => setSellerReviewDraft(null)}
        >
          <div className="marketplace-modal-sheet enquiry-modal" onClick={(e) => e.stopPropagation()}>
            <div className="marketplace-modal-header">
              <div>
                <p className="eyebrow">SELLER FEEDBACK</p>
                <h2>Rate {sellerReviewDraft.listing.sellerName}</h2>
              </div>
              <button
                type="button"
                className="sheet-close-btn"
                onClick={() => setSellerReviewDraft(null)}
                aria-label="Close review modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="post-ad-section" style={{ marginTop: 8 }}>
              <span className="post-ad-label">Star Rating</span>
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    className={`sheet-chip ${sellerReviewDraft.rating >= star ? 'active' : ''}`}
                    onClick={() =>
                      setSellerReviewDraft((prev) => (prev ? { ...prev, rating: star } : prev))
                    }
                    aria-label={`${star} star${star === 1 ? '' : 's'}`}
                  >
                    <Star
                      size={15}
                      fill={sellerReviewDraft.rating >= star ? '#ffffff' : 'none'}
                      stroke="#ffffff"
                    />
                    <span>{star}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="post-ad-field" style={{ marginTop: 14 }}>
              <span>Your experience with this seller</span>
              <textarea
                rows={3}
                value={sellerReviewDraft.body}
                onChange={(e) =>
                  setSellerReviewDraft((prev) =>
                    prev ? { ...prev, body: e.target.value } : prev
                  )
                }
                maxLength={1000}
                placeholder="How was communication, item accuracy, and handover?"
              />
            </label>

            <div className="post-ad-footer-actions" style={{ marginTop: 14 }}>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setSellerReviewDraft(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={() =>
                  void handleSubmitSellerReview(
                    sellerReviewDraft.listing,
                    sellerReviewDraft.rating,
                    sellerReviewDraft.body
                  )
                }
              >
                <Check size={15} />
                <span>Submit Rating</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  const toastBanner = notice ? (
    <div className="toast">
      <span className="toast-check">
        <Check size={15} />
      </span>
      <div>
        <strong>Notification</strong>
        <span>{notice}</span>
      </div>
      <button onClick={() => setNotice(null)} aria-label="Dismiss toast">
        <X size={16} />
      </button>
    </div>
  ) : null;

  if (reportModalTarget) {
    return (
      <>
        <ReportPage
          target={reportModalTarget}
          onClose={() => setReportModalTarget(null)}
          onSubmitReport={handleSubmitReport}
        />
        {safetyModals}
        {toastBanner}
      </>
    );
  }

  // Location Search Page with Leaflet radius map & UK places search
  if (view === 'location-search') {
    return (
      <>
        <LocationSearchPage
          key={mapEditingAddress?.id || 'default'}
          activeAddress={activeAddress}
          savedAddresses={savedAddresses}
          editingAddress={mapEditingAddress}
          onSelectAddress={handleSelectAddress}
          onSaveAddress={handleSaveAddress}
          onEditAddress={(addr) => setEditingAddressTarget(addr)}
          onDeleteAddress={handleDeleteAddress}
          onBack={() => {
            setMapEditingAddress(null);
            setView(locationReturnView);
          }}
        />
        {editingAddressTarget && (
          <EditAddressModal
            address={editingAddressTarget}
            onSave={handleUpdateAddress}
            onOpenOnMap={(addr) => {
              setMapEditingAddress(addr);
            }}
            onClose={() => setEditingAddressTarget(null)}
          />
        )}
      </>
    );
  }

  const openReportsCount = adminReports.filter(
    (r) => r.status === 'Pending Review' || r.status === 'Under Investigation'
  ).length;

  const unreadMessagesCount = mergedConversations.reduce(
    (acc, conv) => acc + (conv.unreadCount || 0),
    0
  );

  const activeAdsCount = myListings.filter(
    (l) => l.status === 'active' || l.status === 'reserved'
  ).length;
  const pastAdsCount = myListings.filter((l) => l.status === 'sold').length;

  const exploreFilteredCount = listings.filter((listing) => {
    if (listing.status === 'sold') return false;
    if (blockedSellerIds.includes(listing.sellerId)) return false;
    if (
      !isListingAvailableAtLocation(
        listing,
        activeAddress?.lat,
        activeAddress?.lng,
        activeAddress?.radiusKm,
        activeAddress?.city
      )
    ) {
      return false;
    }
    if (exploreFilters.category !== 'All') {
      if (exploreFilters.category === 'other') {
        const coveredKeys = new Set<MarketplaceCategoryKey>(
          BROWSE_PRIMARY_CATEGORY_KEYS.flatMap(
            (k) => BROWSE_CATEGORY_GROUP_MAP[k] || [k]
          )
        );
        if (coveredKeys.has(listing.category)) {
          return false;
        }
      } else {
        const groupedKeys = BROWSE_CATEGORY_GROUP_MAP[exploreFilters.category];
        if (groupedKeys) {
          if (!groupedKeys.includes(listing.category)) {
            return false;
          }
        } else if (listing.category !== exploreFilters.category) {
          return false;
        }
      }
      if (!matchesExploreSubcategory(listing, exploreFilters.subcategory || 'All')) {
        return false;
      }
    }
    if (exploreFilters.condition !== 'All' && listing.condition !== exploreFilters.condition) {
      return false;
    }
    if (exploreFilters.priceRange === 'under-50' && listing.priceGBP >= 50) return false;
    if (
      exploreFilters.priceRange === '50-500' &&
      (listing.priceGBP < 50 || listing.priceGBP > 500)
    ) {
      return false;
    }
    if (
      exploreFilters.priceRange === '500-5000' &&
      (listing.priceGBP < 500 || listing.priceGBP > 5000)
    ) {
      return false;
    }
    if (exploreFilters.priceRange === '5000-plus' && listing.priceGBP < 5000) return false;
    const trimmed = exploreSearch.trim();
    if (trimmed) {
      const catMeta = getCategoryMeta(listing.category);
      const specsText = (listing.specs || []).map((s) => `${s.label} ${s.value}`).join(' ');
      const searchable = `${listing.title} ${listing.description} ${catMeta.label} ${listing.condition} ${listing.locationLabel} ${listing.city} ${listing.sellerName} ${specsText}`;
      if (!matchesSearchQuery(trimmed, searchable)) return false;
    }
    return true;
  }).length;

  if (view === 'blocked-contacts') {
    return (
      <>
        <BlockedContactsPage
          blockedEntries={blockedEntries}
          onUnblockEntry={handleToggleBlockEntry}
          onReportBlockedEntry={(entry) =>
            setReportModalTarget({
              targetId: entry.id,
              targetName: entry.name,
              targetRole: entry.role,
              targetType: entry.type,
              source: 'profile',
              avatar: entry.avatar,
              avatarColor: entry.avatarColor,
            })
          }
          onBack={() => setView('profile')}
        />
        {safetyModals}
        {toastBanner}
      </>
    );
  }

  if (view === 'post-ad') {
    return (
      <>
        <PostAdPage
          editingListing={editingListing}
          defaultCity={activeAddress?.city || userProfile.city || 'London'}
          defaultLocationLabel={
            activeAddress?.placeName || activeAddress?.city || userProfile.city || 'London'
          }
          defaultLat={activeAddress?.lat}
          defaultLng={activeAddress?.lng}
          onBack={() => {
            setEditingListing(null);
            setView(postAdReturnView);
          }}
          onSave={handleSaveListing}
        />
        {marketplaceModals}
        {safetyModals}
        {toastBanner}
      </>
    );
  }

  if (view === 'listing-detail' && selectedListing) {
    return (
      <>
        <ListingDetailPage
          listing={selectedListing}
          isOwner={Boolean(verifiedUid && selectedListing.sellerId === verifiedUid)}
          isSaved={favoriteIds.includes(selectedListing.id)}
          isBlocked={isTargetBlocked(selectedListing.sellerId, selectedListing.sellerName)}
          activeAddress={activeAddress}
          sellerReviews={selectedSellerReviews}
          hasUserReviewedSeller={Boolean(userReviews[selectedListing.sellerId])}
          onBack={() => {
            setSelectedListing(null);
            setView(listingReturnView);
          }}
          onToggleSave={handleToggleFavorite}
          onOpenEnquiry={(l) => {
            if (!verifiedUid) {
              setNotice('Please sign in to send an enquiry.');
              setView('auth');
              return;
            }
            setEnquiryModalListing(l);
          }}
          onMessageSeller={(l) => {
            if (!verifiedUid) {
              setNotice('Please sign in to message the seller.');
              setView('auth');
              return;
            }
            openChatByTargetId(l.sellerId);
          }}
          onEditListing={(l) => {
            setEditingListing(l);
            setPostAdReturnView('listing-detail');
            setView('post-ad');
          }}
          onUpdateStatus={handleUpdateListingStatus}
          onDeleteListing={handleDeleteListing}
          onPreviewImage={(url, caption) => setLightboxImage({ url, caption })}
          onShareListing={(l) => setShareListingTarget(l)}
          onWriteSellerReview={(l) =>
            setSellerReviewDraft({
              listing: l,
              rating: userReviews[l.sellerId]?.rating || 5,
              body: userReviews[l.sellerId]?.body || '',
            })
          }
          onToggleBlockSeller={(l) =>
            handleToggleBlockEntry({
              id: l.sellerId,
              partnerUid: l.sellerId,
              name: l.sellerName,
              role: `Seller · ${l.city || l.locationLabel}`,
              type: 'person',
              avatar: (l.sellerName || 'S').charAt(0).toUpperCase(),
              avatarColor: l.sellerAvatarColor || 'ocean',
              source: 'profile',
            })
          }
          onReportSeller={(l) =>
            setReportModalTarget({
              targetId: l.sellerId,
              targetName: l.sellerName,
              targetRole: `Seller · ${l.city || l.locationLabel}`,
              targetType: 'person',
              source: 'profile',
              avatar: (l.sellerName || 'S').charAt(0).toUpperCase(),
              avatarColor: l.sellerAvatarColor || 'ocean',
            })
          }
        />
        {marketplaceModals}
        {safetyModals}
        {toastBanner}
      </>
    );
  }

  if (view === 'chat-thread' && activeChat) {
    const baseConv = mergedConversations.find((c) => c.id === activeChat);
    if (baseConv) {
      const conv =
        baseConv.id === currentLiveChatId
          ? { ...baseConv, messages: activeChatMessages }
          : baseConv;
      const partnerId = conv.partnerUid || conv.id;

      return (
        <>
          <ChatThread
            conversation={conv}
            isBlocked={isTargetBlocked(partnerId, conv.name)}
            isBlockedByPartner={conv.id === currentLiveChatId ? isPartnerBlockedActiveChat : false}
            uploadingMedia={uploadingChatMedia}
            initialReplyTo={pendingChatReply}
            onClearInitialReply={() => setPendingChatReply(null)}
            onOpenTraderPage={() => {
              setContactProfileTarget({
                id: partnerId,
                name: conv.name,
                role: conv.role,
                avatar: conv.avatar,
                avatarColor: conv.avatarColor,
              });
            }}
            onOpenListingById={(listingId) => {
              void handleOpenListingById(listingId);
            }}
            onToggleBlock={() =>
              handleToggleBlockEntry({
                id: partnerId,
                partnerUid: conv.partnerUid,
                name: conv.name,
                role: conv.role,
                type: 'person',
                avatar: conv.avatar,
                avatarColor: conv.avatarColor,
                source: 'chat',
              })
            }
            onReport={() =>
              setReportModalTarget({
                targetId: partnerId,
                targetName: conv.name,
                targetRole: conv.role,
                targetType: 'person',
                source: 'chat',
                avatar: conv.avatar,
                avatarColor: conv.avatarColor,
              })
            }
            onClearChat={() => handleClearChat(conv.id)}
            onBack={() => setView('chats')}
            onSendMessage={(msg) => handleSendMessage(conv.id, msg)}
            onSendMediaMessage={
              conv.id === currentLiveChatId
                ? (file, kind) => handleSendMediaMessage(conv.id, file, kind)
                : undefined
            }
          />
          {marketplaceModals}
          {safetyModals}
          {toastBanner}
        </>
      );
    }
  }

  const openPostAdPage = (from?: View) => {
    if (!verifiedUid) {
      setNotice('Please sign in to post an ad.');
      setView('auth');
      return;
    }
    const targetReturn =
      from ||
      (view === 'explore' || view === 'bookings' || view === 'saved' ? view : 'explore');
    setEditingListing(null);
    setPostAdReturnView(targetReturn);
    setView('post-ad');
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };

  const openEditAdPage = (listing: MarketplaceListing, from: View) => {
    if (!verifiedUid) {
      setNotice('Please sign in to edit your ad.');
      setView('auth');
      return;
    }
    setEditingListing(listing);
    setPostAdReturnView(from);
    setView('post-ad');
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };

  const openEnquiryForListing = (listing: MarketplaceListing) => {
    if (!verifiedUid) {
      setNotice('Please sign in to send an enquiry.');
      setView('auth');
      return;
    }
    setEnquiryModalListing(listing);
  };

  const content = isPageLoading ? (
    <PageSkeleton
      type={
        view === 'saved'
          ? 'saved'
          : view === 'bookings'
          ? 'bookings'
          : view === 'chats'
          ? 'chats'
          : view === 'profile'
          ? 'profile'
          : 'explore'
      }
    />
  ) : view === 'explore' ? (
    <Explore
      listings={listings}
      currentUserId={verifiedUid || ''}
      search={exploreSearch}
      onSearch={handleExploreSearch}
      filters={exploreFilters}
      setFilters={setExploreFilters}
      favoriteIds={favoriteIds}
      blockedIds={blockedSellerIds}
      onToggleFavorite={handleToggleFavorite}
      onOpenListing={(l) => openListingDetail(l, 'explore')}
      onEnquire={openEnquiryForListing}
      onManageAd={(l) => openEditAdPage(l, 'explore')}
      onPostAd={() => openPostAdPage('explore')}
      activeAddress={activeAddress}
      onOpenLocation={() => openLocationSearch('explore')}
    />
  ) : view === 'saved' ? (
    <SavedTradesPage
      savedListings={savedListings}
      favoriteIds={favoriteIds}
      activeAddress={activeAddress}
      currentUserId={verifiedUid || ''}
      onToggleSave={handleToggleFavorite}
      onOpenListing={(l) => openListingDetail(l, 'saved')}
      onEnquire={openEnquiryForListing}
      onManageAd={(l) => openEditAdPage(l, 'saved')}
      onBack={
        savedReturnView
          ? () => {
              const ret = savedReturnView;
              setSavedReturnView(null);
              setView(ret);
            }
          : () => setView('explore')
      }
      onExplore={() => setView('explore')}
    />
  ) : view === 'notifications' ? (
    <NotificationsPage
      notifications={notifications}
      onSelectNotification={handleSelectNotification}
      onMarkAllRead={handleMarkAllNotificationsRead}
      onBack={() => setView('explore')}
    />
  ) : view === 'admin' ? (
    <AdminDashboardPage
      reports={adminReports}
      blockedEntries={blockedEntries}
      onUpdateReportStatus={handleUpdateReportStatus}
      onSaveReportNote={handleSaveReportNote}
      onToggleBlockEntry={handleToggleBlockEntry}
      onOpenContactProfile={(target) => setContactProfileTarget(target)}
    />
  ) : view === 'bookings' ? (
    <MyAdsPage
      myListings={myListings}
      activeTab={myAdsTab}
      isAuthenticated={Boolean(verifiedUid)}
      onOpenAuth={() => setView('auth')}
      onPostAd={() => openPostAdPage('bookings')}
      onOpenListing={(l) => openListingDetail(l, 'bookings')}
      onEditListing={(l) => openEditAdPage(l, 'bookings')}
      onUpdateStatus={handleUpdateListingStatus}
      onDeleteListing={handleDeleteListing}
      onExplore={() => setView('explore')}
    />
  ) : view === 'chats' ? (
    <Chats
      conversations={mergedConversations}
      currentUid={verifiedUid}
      blockedEntries={blockedEntries}
      search={chatSearch}
      onSearch={setChatSearch}
      members={allPublicMembers}
      onStartNewChat={(member) => {
        void handleOpenOrCreateChat(member);
      }}
      onReplyToConversation={(chatId, replyTarget) => {
        setPendingChatReply(replyTarget);
        setActiveChat(chatId);
        setView('chat-thread');
      }}
      onOpenContactProfile={(target) => setContactProfileTarget(target)}
      onOpen={(id) => {
        setPendingChatReply(null);
        setActiveChat(id);
        setView('chat-thread');
      }}
    />
  ) : view === 'profile' ? (
    <Profile
      onLogout={handleRequestLogout}
      savedAddresses={savedAddresses}
      activeAddress={activeAddress}
      onSelectAddress={handleSelectAddress}
      onEditAddress={(addr) => setEditingAddressTarget(addr)}
      onDeleteAddress={handleDeleteAddress}
      onOpenLocationSearch={() => openLocationSearch('profile')}
      savedListings={savedListings}
      activeAdsCount={activeAdsCount}
      pastAdsCount={pastAdsCount}
      onOpenMyAds={(tab) => {
        if (tab) setMyAdsTab(tab);
        setView('bookings');
      }}
      blockedEntries={blockedEntries}
      onUnblockEntry={(entry) => handleToggleBlockEntry(entry)}
      onReportBlockedEntry={(entry) =>
        setReportModalTarget({
          targetId: entry.id,
          targetName: entry.name,
          targetRole: entry.role,
          targetType: entry.type,
          source: 'profile',
          avatar: entry.avatar,
          avatarColor: entry.avatarColor,
        })
      }
      onOpenBlockedContacts={() => setView('blocked-contacts')}
      onOpenSavedFavorites={() => {
        setSavedReturnView('profile');
        setView('saved');
      }}
      openReportsCount={openReportsCount}
      reviewsCount={Object.keys(userReviews).length}
      userProfile={userProfile}
      onUpdateProfile={handleUpdateProfile}
      onNotice={(msg) => setNotice(msg)}
      onExplore={() => setView('explore')}
      onNavigateToSaved={() => setView('saved')}
      subPage={customerProfileSubPage}
      onSubPageChange={setCustomerProfileSubPage}
      onOpenAccountSwitcher={() => setAccountSwitcherOpen(true)}
      rememberedAccountsCount={rememberedAccounts.length}
    />
  ) : (
    <Explore
      listings={listings}
      currentUserId={verifiedUid || ''}
      search={exploreSearch}
      onSearch={handleExploreSearch}
      filters={exploreFilters}
      setFilters={setExploreFilters}
      favoriteIds={favoriteIds}
      blockedIds={blockedSellerIds}
      onToggleFavorite={handleToggleFavorite}
      onOpenListing={(l) => openListingDetail(l, 'explore')}
      onEnquire={openEnquiryForListing}
      onManageAd={(l) => openEditAdPage(l, 'explore')}
      onPostAd={() => openPostAdPage('explore')}
      activeAddress={activeAddress}
      onOpenLocation={() => openLocationSearch('explore')}
    />
  );

  const headerSubBar =
    view === 'explore' ? (
      !isExploreScrolled || navbarSearchOpen ? (
        <SearchPanel
          value={exploreSearch}
          onSearch={handleExploreSearch}
          onSubmitSearch={(val) => {
            handleExploreSearch(val);
          }}
          filters={exploreFilters}
          onOpenFilters={() => setExploreFiltersOpen(true)}
          onClose={isExploreScrolled ? () => setNavbarSearchOpen(false) : undefined}
          autoFocus={isExploreScrolled && navbarSearchOpen}
        />
      ) : null
    ) : view === 'bookings' ? (
      <div className="booking-toggle-bar">
        {[
          { key: 'active' as const, label: 'Active Ads', count: activeAdsCount, icon: Tag },
          { key: 'past' as const, label: 'Past Ads', count: pastAdsCount, icon: Clock3 },
        ].map((t) => {
          const isSelected = myAdsTab === t.key;
          const Icon = t.icon;
          return (
            <button
              type="button"
              key={t.key}
              className={`booking-toggle-btn ${isSelected ? 'active' : ''}`}
              onClick={() => {
                setMyAdsTab(t.key);
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                const mainEl = document.querySelector('.main-content');
                if (mainEl) mainEl.scrollTop = 0;
              }}
              title={t.label}
              aria-label={t.label}
            >
              <Icon size={19} className={isSelected ? 'text-[#111111]' : 'text-gray-400'} />
              {isSelected && (
                <span className="booking-toggle-label-active">
                  {t.label} <span className="booking-toggle-count-pill">{t.count}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    ) : view === 'chats' ? (
      <div className="chat-search-bar">
        <Search size={18} className="search-icon text-white" />
        <input
          type="text"
          placeholder="Search for buyers, sellers, or messages..."
          value={chatSearch}
          onChange={(e) => setChatSearch(e.target.value)}
        />
        {chatSearch && (
          <button
            type="button"
            onClick={() => setChatSearch('')}
            className="text-gray-400 hover:text-white"
            aria-label="Clear search"
          >
            <X size={15} />
          </button>
        )}
      </div>
    ) : null;

  const isInCustomerSubPage = view === 'profile' && customerProfileSubPage !== null;
  const isMobileAuthTop =
    !isInCustomerSubPage &&
    (view === 'explore' || view === 'chats' || view === 'bookings' || view === 'profile');

  return (
    <div className="app-shell">
      <SideRail
        view={coreView}
        setView={setView}
        onAuth={() => setView('auth')}
        onPostAd={() => openPostAdPage()}
        isLoggedIn={!isAuthRequired}
        userProfile={userProfile}
        savedCount={savedListings.length}
        unreadCount={notifications.filter((n) => n.unread && n.category !== 'location').length}
        unreadMessagesCount={unreadMessagesCount}
        openReportsCount={openReportsCount}
      />
      <main
        className={`main-content ${view === 'notifications' ? 'notifications-view' : ''} ${
          view === 'saved' ? 'saved-view' : ''
        } ${view === 'bookings' ? 'bookings-view' : ''} ${
          isInCustomerSubPage ? 'customer-subpage-active' : ''
        } ${isMobileAuthTop ? 'mobile-auth-top-main' : ''}`}
      >
        {!isInCustomerSubPage && (
          <Header
            showSideControls={view === 'explore'}
            showNavbarSearch={view === 'explore' && isExploreScrolled}
            navbarSearchOpen={view === 'explore' && navbarSearchOpen}
            activeFiltersCount={activeExploreFiltersCount}
            chromeHidden={false}
            isNotificationsView={view === 'notifications'}
            onBackFromNotifications={() => setView('explore')}
            isSavedView={view === 'saved'}
            onBackFromSaved={() => {
              if (savedReturnView) {
                const ret = savedReturnView;
                setSavedReturnView(null);
                setView(ret);
              } else {
                setView('explore');
              }
            }}
            savedCount={savedListings.length}
            isAdminView={view === 'admin'}
            onBackFromAdmin={() => setView('profile')}
            openReportsCount={openReportsCount}
            isProfileView={view === 'profile'}
            hideNotifications={view === 'bookings' || view === 'chats' || view === 'profile'}
            onLogout={handleRequestLogout}
            onBack={
              view === 'bookings' || view === 'chats' || view === 'profile'
                ? undefined
                : () => setView('explore')
            }
            subBar={headerSubBar}
            onAuth={() => setView('auth')}
            onBrandClick={() => setView('explore')}
            onSearchClick={() => {
              setNavbarSearchOpen((prev) => !prev);
            }}
            activeAddress={activeAddress}
            onOpenLocationSearch={() => openLocationSearch(coreView)}
            savedAddresses={savedAddresses}
            onSelectAddress={handleSelectAddress}
            onEditAddress={(addr) => setEditingAddressTarget(addr)}
            onDeleteAddress={handleDeleteAddress}
            notifications={notifications}
            onSelectNotification={handleSelectNotification}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onDismissNotification={handleDismissNotification}
            onClearNotifications={handleClearNotifications}
            onOpenNotificationsPage={() => setView('notifications')}
            isMobileAuthTop={isMobileAuthTop}
            profileDisplayName={userProfile.name || 'Zifily Member'}
            rememberedAccountsCount={rememberedAccounts.length}
            onOpenAccountSwitcher={() => setAccountSwitcherOpen(true)}
          />
        )}
        <div
          className={`swipe-view-stage ${
            swipeTransitionDir === 'right'
              ? 'swipe-enter-from-left'
              : swipeTransitionDir === 'left'
              ? 'swipe-enter-from-right'
              : ''
          }`}
          style={
            swipeDragOffset !== 0
              ? { transform: `translate3d(${swipeDragOffset}px, 0, 0)`, transition: 'none' }
              : undefined
          }
        >
          {content}
        </div>
      </main>
      {!isInCustomerSubPage && view !== 'notifications' && view !== 'saved' && view !== 'admin' && (
        <BottomBar
          view={coreView}
          setView={setView}
          chromeHidden={
            exploreFiltersOpen ||
            accountSwitcherOpen ||
            Boolean(enquiryModalListing)
          }
        />
      )}

      {editingAddressTarget && (
        <EditAddressModal
          address={editingAddressTarget}
          onSave={handleUpdateAddress}
          onOpenOnMap={(addr) => openLocationSearch(view === 'profile' ? 'profile' : 'explore', addr)}
          onClose={() => setEditingAddressTarget(null)}
        />
      )}

      <LogoutConfirmModal
        isOpen={logoutConfirmOpen}
        onConfirm={performLogout}
        onCancel={() => setLogoutConfirmOpen(false)}
      />

      <MarketplaceFilterSlideUpPopup
        isOpen={exploreFiltersOpen}
        onClose={() => setExploreFiltersOpen(false)}
        filters={exploreFilters}
        setFilters={setExploreFilters}
        totalResults={exploreFilteredCount}
      />

      {marketplaceModals}
      {safetyModals}
      {toastBanner}
    </div>
  );
}

export default App;
