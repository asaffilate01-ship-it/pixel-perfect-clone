/** Unknown or failed verification cannot grant Pro access or enable ad placements. */
export function entitlementState(authLoading: boolean, signedIn: boolean, pending: boolean, failed: boolean, value?: { ad_free?: boolean; pro_active?: boolean } | null) {
  const loading = authLoading || (signedIn && pending);
  const error = !authLoading && signedIn && failed;
  const verified = !loading && !error && signedIn;
  return {
    loading,
    error,
    adFree: verified && value?.ad_free === true,
    pro: verified && value?.pro_active === true,
    showAds: !loading && !error && !(verified && value?.ad_free === true),
  };
}
