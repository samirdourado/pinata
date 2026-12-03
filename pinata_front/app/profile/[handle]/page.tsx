"use client";

import { use } from "react";
import { ProfileView } from "@/components/ProfileView";
import { useProfile } from "@/components/SocialProvider";

export default function PublicProfilePage(
  props: PageProps<"/profile/[handle]">,
) {
  const { handle } = use(props.params);
  const { profile, error } = useProfile(decodeURIComponent(handle).toLowerCase());

  if (error) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-16 text-center sm:px-8">
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      </main>
    );
  }

  if (profile === undefined) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-8">
        <p role="status" className="text-sm text-muted">
          Loading profile...
        </p>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-16 text-center sm:px-8">
        <h1 className="text-2xl font-black text-foreground">
          Profile not found
        </h1>
        <p className="mt-2 text-sm text-muted">
          There is no Pinata profile with this username.
        </p>
      </main>
    );
  }

  return <ProfileView profile={profile} />;
}
