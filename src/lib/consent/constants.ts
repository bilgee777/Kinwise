/**
 * Consent storage constants, in a plain module so the server layout can use
 * them for the pre-paint script (values imported from a "use client" module
 * are client references on the server, not values).
 */
export const CONSENT_STORAGE_KEY = "soulsync:consent";
/** Bumping this (e.g. when a new analytics vendor is added) asks everyone again. */
export const CONSENT_VERSION = 1;
/** Set on <html> once a decision exists, so CSS can hide the banner before React loads. */
export const CONSENT_DECIDED_ATTRIBUTE = "data-consent";

/**
 * Runs in <head> before first paint: marks <html> when a valid decision is
 * stored, so the server-rendered banner never flashes for returning visitors.
 */
export const CONSENT_PRE_PAINT_SCRIPT = `try{var c=JSON.parse(localStorage.getItem(${JSON.stringify(CONSENT_STORAGE_KEY)})||"null");if(c&&c.v===${CONSENT_VERSION}&&typeof c.analytics==="boolean")document.documentElement.setAttribute(${JSON.stringify(CONSENT_DECIDED_ATTRIBUTE)},"decided")}catch(e){}`;
