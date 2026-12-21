type NavigatorWithAppBadge = Navigator & {
  setAppBadge?: (contents?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export const updateAppBadge = async (count: number) => {
  if (typeof navigator === 'undefined') return;

  const badgeNavigator = navigator as NavigatorWithAppBadge;

  try {
    if (count > 0) {
      await badgeNavigator.setAppBadge?.(count);
    } else if (badgeNavigator.clearAppBadge) {
      await badgeNavigator.clearAppBadge();
    } else {
      await badgeNavigator.setAppBadge?.(0);
    }
  } catch (error) {
    console.error('Failed to update the app icon badge:', error);
  }
};
