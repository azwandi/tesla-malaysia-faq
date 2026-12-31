import type { PostHog } from "posthog-js";

type EventProperties = Record<string, string | number | boolean | null | undefined>;

const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY;
const POSTHOG_HOST = import.meta.env.VITE_POSTHOG_HOST || "https://us.i.posthog.com";

// Loaded on demand so analytics never delays the first render
let client: Promise<PostHog> | undefined;

const isAnalyticsEnabled = () => Boolean(import.meta.env.PROD && POSTHOG_KEY);

const isPublicRoute = (pathname: string) => !pathname.startsWith("/admin");

export const initAnalytics = () => {
  if (!isAnalyticsEnabled()) return;

  client = import("posthog-js").then(({ default: posthog }) => {
    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      capture_pageview: false,
      capture_pageleave: true,
      person_profiles: "identified_only",
    });
    return posthog;
  });
  // A failed load (offline, ad blocker) only means no analytics
  client.catch(() => {});
};

export const trackEvent = (eventName: string, properties?: EventProperties) => {
  client?.then((posthog) => posthog.capture(eventName, properties)).catch(() => {});
};

export const trackPageView = (pathname: string, search = "") => {
  if (!isPublicRoute(pathname)) return;

  trackEvent("$pageview", {
    $current_url: `${window.location.origin}${pathname}${search}`,
    path: pathname,
  });
};
