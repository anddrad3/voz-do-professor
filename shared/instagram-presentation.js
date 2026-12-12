export function isInstagramReel(post) {
  return (
    post.media_product_type === 'REELS' ||
    post.media_type === 'VIDEO' ||
    (post.queued ? post.asset : post.job?.asset)?.endsWith('.mp4') ||
    (post.queued ? post.payload?.mediaType : post.job?.payload?.mediaType) === 'REELS'
  );
}
export function filterInstagramPosts(posts, mode) {
  if (mode === 'images') return posts.filter((post) => !isInstagramReel(post));
  if (mode === 'reels') return posts.filter(isInstagramReel);
  return posts;
}
