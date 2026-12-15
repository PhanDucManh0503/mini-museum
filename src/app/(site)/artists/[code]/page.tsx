import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArtworkCard } from "@/components/artwork-card";
import { ProfileAvatar } from "@/components/profile-avatar";
import { listArtworksByArtist } from "@/lib/artworks/repository";
import { avatarOf } from "@/lib/profile/fields";
import { getPublicProfile } from "@/lib/profile/public";

/**
 * P2.3: a student's public page. Only what get_public_profile() returns (name, avatar, bio) and their approved works:
 * never an email, real name, class, school or phone number. A wrong code, an unconfirmed account and a locked one
 * all answer 404 (src/proxy.ts checks first, so it is a real 404).
 *
 * Kept out of search engines and the sitemap: these are children's pages, found through the works they drew.
 */
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/artists/[code]">): Promise<Metadata> {
  const profile = await getPublicProfile((await params).code);
  return { title: profile?.displayName ?? "Không tìm thấy", robots: { index: false, follow: true } };
}

export default async function ArtistPage({ params }: PageProps<"/artists/[code]">) {
  const { code } = await params;
  const profile = await getPublicProfile(code);
  if (!profile) notFound();
  const works = await listArtworksByArtist(profile.publicCode);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <header className="flex items-center gap-4 sm:gap-6">
        <ProfileAvatar avatar={avatarOf(profile)} size={88} />
        <div>
          <h1 className="font-display text-3xl font-bold sm:text-4xl">{profile.displayName}</h1>
          {profile.bio && <p className="mt-2 max-w-2xl text-ink-soft">{profile.bio}</p>}
        </div>
      </header>

      <section aria-labelledby="works-heading" className="mt-10">
        <h2 id="works-heading" className="font-display text-xl font-bold sm:text-2xl">
          Tác phẩm
        </h2>
        {works.length === 0 ? (
          <p className="mt-3 text-ink-soft">Chưa có tác phẩm nào được trưng bày.</p>
        ) : (
          <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
            {works.map((artwork) => (
              <li key={artwork.code}>
                <ArtworkCard artwork={artwork} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
