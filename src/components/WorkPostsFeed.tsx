import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Heart,
  Image as ImageIcon,
  Loader2,
  MapPin,
  MessageCircle,
  Plus,
  Tag,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { uploadMediaAsset } from '../firebase';

export interface WorkPostMediaItem {
  id: string;
  type: 'image' | 'video';
  url: string;
}

export interface WorkPost {
  id: string;
  authorId: string;
  authorName: string;
  authorRole?: string;
  authorCity?: string;
  authorAvatar: string;
  authorColor: string;
  authorCategory: 'services' | 'professionals' | 'resturantants';
  caption: string;
  tag?: string;
  locationLabel?: string;
  media: WorkPostMediaItem[];
  likedBy: string[];
  likeCount: number;
  createdAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkPostsFeedAuthorProfile {
  uid: string;
  name: string;
  role: string;
  city: string;
  avatar: string;
  color: string;
  category: 'services' | 'professionals' | 'resturantants';
}

export interface WorkPostPayload {
  caption: string;
  tag: string;
  locationLabel: string;
  media: WorkPostMediaItem[];
}

export interface WorkPostsFeedProps {
  posts: WorkPost[];
  currentUserId: string | null;
  canManage?: boolean;
  authorProfile?: WorkPostsFeedAuthorProfile;
  onCreatePost?: (payload: WorkPostPayload) => Promise<void>;
  onUpdatePost?: (postId: string, payload: WorkPostPayload) => Promise<void>;
  onDeletePost?: (post: WorkPost) => void;
  onToggleLike?: (post: WorkPost) => void;
  onMessageAuthor?: (post: WorkPost) => void;
  onNotice?: (msg: string) => void;
  emptyTitle?: string;
  emptySubtitle?: string;
}

function formatRelativeDate(tsMs: number): string {
  if (!tsMs || !Number.isFinite(tsMs)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(tsMs).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function WorkPostsFeed({
  posts,
  currentUserId,
  canManage = false,
  authorProfile,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
  onToggleLike,
  onMessageAuthor,
  onNotice,
  emptyTitle = 'No work posts yet',
  emptySubtitle = 'Share photos or short videos of recent projects to showcase your craftsmanship.',
}: WorkPostsFeedProps) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<WorkPost | null>(null);
  const [caption, setCaption] = useState('');
  const [tag, setTag] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [media, setMedia] = useState<WorkPostMediaItem[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [activeSlideByPost, setActiveSlideByPost] = useState<Record<string, number>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const visiblePosts = useMemo(() => {
    const base =
      canManage && authorProfile?.uid
        ? posts.filter((p) => p.authorId === authorProfile.uid)
        : posts;
    return [...base].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }, [posts, canManage, authorProfile?.uid]);

  const openCreateModal = () => {
    setEditingPost(null);
    setCaption('');
    setTag('');
    setLocationLabel(authorProfile?.city || '');
    setMedia([]);
    setFormError(null);
    setComposerOpen(true);
  };

  const openEditModal = (post: WorkPost) => {
    setEditingPost(post);
    setCaption(post.caption || '');
    setTag(post.tag || '');
    setLocationLabel(post.locationLabel || post.authorCity || '');
    setMedia(Array.isArray(post.media) ? [...post.media] : []);
    setFormError(null);
    setComposerOpen(true);
  };

  const closeModal = () => {
    if (submitting || uploadingMedia) return;
    setComposerOpen(false);
    setEditingPost(null);
    setFormError(null);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = Math.max(0, 8 - media.length);
    if (remaining === 0) {
      setFormError('You can attach up to 8 photos or videos per post.');
      return;
    }

    setFormError(null);
    setUploadingMedia(true);
    try {
      const uploaded: WorkPostMediaItem[] = [];
      for (const file of files.slice(0, remaining)) {
        if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
          continue;
        }
        const res = await uploadMediaAsset(file, 'work_posts');
        if (res.kind === 'image' || res.kind === 'video') {
          uploaded.push({
            id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            type: res.kind,
            url: res.url,
          });
        }
      }
      if (uploaded.length === 0) {
        setFormError('Please select valid image or video files.');
      } else {
        setMedia((prev) => [...prev, ...uploaded].slice(0, 8));
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not upload media.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedCaption = caption.trim();
    if (!trimmedCaption) {
      setFormError('Please write a short description of your work.');
      return;
    }
    if (media.length === 0) {
      setFormError('Please add at least 1 photo or video to publish your work post.');
      return;
    }

    const payload: WorkPostPayload = {
      caption: trimmedCaption.slice(0, 1500),
      tag: tag.trim().slice(0, 40),
      locationLabel: locationLabel.trim().slice(0, 100),
      media: media.slice(0, 8),
    };

    setSubmitting(true);
    try {
      if (editingPost && onUpdatePost) {
        await onUpdatePost(editingPost.id, payload);
        onNotice?.('Work post updated.');
      } else if (onCreatePost) {
        await onCreatePost(payload);
        onNotice?.('Work post published.');
      }
      setComposerOpen(false);
      setEditingPost(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save work post.');
    } finally {
      setSubmitting(false);
    }
  };

  const stepSlide = (postId: string, total: number, dir: -1 | 1) => {
    if (total <= 1) return;
    setActiveSlideByPost((prev) => {
      const current = prev[postId] ?? 0;
      const next = (current + dir + total) % total;
      return { ...prev, [postId]: next };
    });
  };

  return (
    <div className="space-y-5">
      {canManage && (onCreatePost || onUpdatePost) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2d2d2d] bg-[#1f1f1f] p-4">
          <div>
            <strong className="block text-[15px] font-semibold text-white">
              Showcase your recent projects
            </strong>
            <span className="text-[13px] text-[#9a9f9f]">
              Post before-and-after photos or clips so local customers can see your work.
            </span>
          </div>
          <button
            type="button"
            className="primary-button"
            onClick={openCreateModal}
          >
            <Plus size={16} />
            <span>New Work Post</span>
          </button>
        </div>
      )}

      {visiblePosts.length === 0 ? (
        <div className="pro-empty-inline flex flex-col items-center gap-2 py-10 text-center">
          <div className="mb-1 grid h-11 w-11 place-items-center rounded-full bg-[#262626] text-[#5b9bd5]">
            <ImageIcon size={20} />
          </div>
          <strong className="text-[15px] text-white">{emptyTitle}</strong>
          <p className="max-w-md text-[13px] text-[#9a9f9f]">{emptySubtitle}</p>
          {canManage && onCreatePost && (
            <button
              type="button"
              className="secondary-button mt-2"
              onClick={openCreateModal}
            >
              <Plus size={15} />
              <span>Create your first post</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {visiblePosts.map((post) => {
            const mediaList = Array.isArray(post.media) ? post.media : [];
            const activeIndex = Math.min(
              activeSlideByPost[post.id] ?? 0,
              Math.max(0, mediaList.length - 1)
            );
            const activeItem = mediaList[activeIndex];
            const likedBy = Array.isArray(post.likedBy) ? post.likedBy : [];
            const isLiked = Boolean(currentUserId && likedBy.includes(currentUserId));
            const isAuthor = Boolean(currentUserId && post.authorId === currentUserId);
            const likeCount =
              typeof post.likeCount === 'number' ? post.likeCount : likedBy.length;

            return (
              <article
                key={post.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#2d2d2d] bg-[#1f1f1f]"
              >
                {/* Header */}
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`avatar avatar-${post.authorColor || 'ocean'} shrink-0`}
                    >
                      {(post.authorAvatar || post.authorName || 'Z').charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <strong className="block truncate text-[14px] font-semibold text-white">
                        {post.authorName}
                      </strong>
                      <span className="block truncate text-[12px] text-[#9a9f9f]">
                        {[post.authorRole, formatRelativeDate(post.createdAtMs)]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  </div>

                  {canManage && isAuthor && (
                    <div className="flex items-center gap-1.5">
                      {onUpdatePost && (
                        <button
                          type="button"
                          className="grid h-8 w-8 place-items-center rounded-lg bg-[#262626] text-[#d6dad8] hover:bg-[#303030] hover:text-white"
                          onClick={() => openEditModal(post)}
                          aria-label="Edit post"
                          title="Edit post"
                        >
                          <Edit3 size={14} />
                        </button>
                      )}
                      {onDeletePost && (
                        <button
                          type="button"
                          className="grid h-8 w-8 place-items-center rounded-lg bg-[#262626] text-[#ff9074] hover:bg-[#352320]"
                          onClick={() => setConfirmDeleteId(post.id)}
                          aria-label="Delete post"
                          title="Delete post"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Delete confirmation bar */}
                {confirmDeleteId === post.id && onDeletePost && (
                  <div className="flex items-center justify-between gap-2 border-y border-[#3a2623] bg-[#291b19] px-4 py-2.5 text-[13px]">
                    <span className="text-[#ffd5cc]">Delete this work post?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="rounded-lg bg-[#2f2f2f] px-2.5 py-1 text-[12px] font-medium text-white"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="rounded-lg bg-[#e5534b] px-2.5 py-1 text-[12px] font-semibold text-white"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onDeletePost(post);
                          onNotice?.('Work post deleted.');
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}

                {/* Media Carousel */}
                {activeItem && (
                  <div className="relative aspect-[4/3] w-full bg-[#121212]">
                    {activeItem.type === 'video' ? (
                      <video
                        src={activeItem.url}
                        controls
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <img
                        src={activeItem.url}
                        alt={post.caption}
                        loading="lazy"
                        className="h-full w-full cursor-zoom-in object-cover"
                        onClick={() => setLightboxUrl(activeItem.url)}
                      />
                    )}

                    {mediaList.length > 1 && (
                      <>
                        <button
                          type="button"
                          className="absolute left-2.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"
                          onClick={() => stepSlide(post.id, mediaList.length, -1)}
                          aria-label="Previous media"
                        >
                          <ChevronLeft size={16} />
                        </button>
                        <button
                          type="button"
                          className="absolute right-2.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"
                          onClick={() => stepSlide(post.id, mediaList.length, 1)}
                          aria-label="Next media"
                        >
                          <ChevronRight size={16} />
                        </button>
                        <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1">
                          {mediaList.map((m, idx) => (
                            <button
                              key={m.id || idx}
                              type="button"
                              onClick={() =>
                                setActiveSlideByPost((prev) => ({ ...prev, [post.id]: idx }))
                              }
                              aria-label={`Slide ${idx + 1}`}
                              className={`h-1.5 rounded-full transition-all ${
                                idx === activeIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/45'
                              }`}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Caption & Meta */}
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <p className="whitespace-pre-line text-[14px] leading-relaxed text-[#e8eae8]">
                    {post.caption}
                  </p>

                  {(post.tag || post.locationLabel) && (
                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#9a9f9f]">
                      {post.tag && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#262626] px-2.5 py-1 text-[#d6dad8]">
                          <Tag size={11} className="text-[#5b9bd5]" />
                          <span>{post.tag}</span>
                        </span>
                      )}
                      {post.locationLabel && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#262626] px-2.5 py-1">
                          <MapPin size={11} className="text-[#5b9bd5]" />
                          <span>{post.locationLabel}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {/* Footer Actions */}
                  <div className="mt-auto flex items-center justify-between border-t border-[#2d2d2d] pt-3">
                    <button
                      type="button"
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium transition ${
                        isLiked
                          ? 'bg-[#331f24] text-[#ff7b8a]'
                          : 'bg-[#262626] text-[#d6dad8] hover:bg-[#303030]'
                      }`}
                      onClick={() => onToggleLike?.(post)}
                    >
                      <Heart
                        size={15}
                        fill={isLiked ? 'currentColor' : 'none'}
                      />
                      <span className="tabular-nums">{likeCount}</span>
                    </button>

                    {!canManage && onMessageAuthor && !isAuthor && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#262626] px-3 py-1.5 text-[13px] font-medium text-white hover:bg-[#303030]"
                        onClick={() => onMessageAuthor(post)}
                      >
                        <MessageCircle size={14} />
                        <span>Enquire</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Composer / Edit Modal */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingPost ? 'Edit Work Post' : 'New Work Post'}
          onClick={closeModal}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#2d2d2d] bg-[#1a1a1a] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#2d2d2d] pb-3">
              <div>
                <p className="eyebrow">WORK SHOWCASE</p>
                <h2 className="text-[20px] font-bold text-white">
                  {editingPost ? 'Edit work post' : 'Publish work post'}
                </h2>
              </div>
              <button
                type="button"
                className="grid h-9 w-9 place-items-center rounded-full bg-[#262626] text-[#d6dad8] hover:text-white"
                onClick={closeModal}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
              {formError && (
                <div className="rounded-xl border border-[#5a2a27] bg-[#2c1716] px-3.5 py-2.5 text-[13px] text-[#ffb4ab]">
                  {formError}
                </div>
              )}

              <div>
                <div className="mb-2 flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-white">
                    Photos &amp; Videos ({media.length}/8)
                  </span>
                  <span className="text-[#9a9f9f]">At least 1 required</span>
                </div>

                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                  {media.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="relative aspect-square overflow-hidden rounded-xl border border-[#2d2d2d] bg-[#121212]"
                    >
                      {item.type === 'video' ? (
                        <div className="grid h-full w-full place-items-center bg-[#18222c] text-[#5b9bd5]">
                          <Video size={22} />
                        </div>
                      ) : (
                        <img
                          src={item.url}
                          alt={`Work media ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <button
                        type="button"
                        className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/75 text-white"
                        onClick={() => setMedia((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove media"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}

                  {media.length < 8 && (
                    <button
                      type="button"
                      className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#3b4240] bg-[#202020] text-[12px] font-medium text-[#d6dad8] hover:border-[#5b9bd5] hover:text-white"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingMedia}
                    >
                      {uploadingMedia ? (
                        <Loader2 size={18} className="animate-spin text-[#5b9bd5]" />
                      ) : (
                        <Upload size={18} className="text-[#5b9bd5]" />
                      )}
                      <span>{uploadingMedia ? 'Adding...' : 'Add media'}</span>
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleFilesSelected(e)}
                />
              </div>

              <label className="block space-y-1.5">
                <span className="text-[13px] font-semibold text-white">Description</span>
                <textarea
                  rows={4}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={1500}
                  placeholder="Describe the project, materials used, or outcome..."
                  className="w-full rounded-xl border border-[#2d2d2d] bg-[#141414] p-3 text-[14px] text-white outline-none focus:border-[#5b9bd5]"
                  required
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-[13px] font-semibold text-white">
                    Category Tag (Optional)
                  </span>
                  <input
                    type="text"
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                    maxLength={40}
                    placeholder="e.g. Kitchen Refit"
                    className="w-full rounded-xl border border-[#2d2d2d] bg-[#141414] px-3 py-2.5 text-[14px] text-white outline-none focus:border-[#5b9bd5]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[13px] font-semibold text-white">
                    Location (Optional)
                  </span>
                  <input
                    type="text"
                    value={locationLabel}
                    onChange={(e) => setLocationLabel(e.target.value)}
                    maxLength={100}
                    placeholder="e.g. Camden, London"
                    className="w-full rounded-xl border border-[#2d2d2d] bg-[#141414] px-3 py-2.5 text-[14px] text-white outline-none focus:border-[#5b9bd5]"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={closeModal}
                  disabled={submitting || uploadingMedia}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={submitting || uploadingMedia}
                >
                  {submitting && <Loader2 size={15} className="animate-spin" />}
                  <span>{editingPost ? 'Save Changes' : 'Publish Post'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Preview */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close preview"
          >
            <X size={20} />
          </button>
          <img
            src={lightboxUrl}
            alt="Work showcase preview"
            className="max-h-[88vh] max-w-[92vw] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
