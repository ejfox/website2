/**
 * @file umamiEvent.ts
 * @description Server-side custom event → self-hosted Umami (/api/send), for
 *   things that never happen in a browser, like a Cal.com booking arriving by
 *   webhook. Never throws: analytics must not fail the caller.
 *
 * Gotcha: Umami silently drops bot user agents (it answers {"beep":"boop"}
 *   with a 200 and records nothing), so this sends a browser UA. Tested
 *   2026-11-30 on Umami 3.4. Each call is its own session located at the VPS,
 *   so read these events by name and data, not by country or device.
 *
 * Privacy: callers pass channel classes, utm values and site paths only.
 *   Never names, emails or booking answers.
 */
const UMAMI_SEND = 'https://umami.tools.ejfox.com/api/send'
const WEBSITE_ID = '165590cb-c361-4ad8-9459-6c6390744c64'
const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

export async function sendUmamiEvent(
  name: string,
  data: Record<string, string | number | undefined> = {},
  url = '/calendar'
): Promise<boolean> {
  // Drop empty props so Umami doesn't store blank strings.
  const clean = Object.fromEntries(
    Object.entries(data).filter(([, v]) => v !== undefined && v !== '')
  )
  try {
    const res = await $fetch<Record<string, unknown>>(UMAMI_SEND, {
      method: 'POST',
      headers: { 'user-agent': BROWSER_UA },
      body: {
        type: 'event',
        payload: {
          website: WEBSITE_ID,
          hostname: 'ejfox.com',
          url,
          language: 'en-US',
          name,
          data: clean,
        },
      },
      timeout: 4000,
    })
    // A 200 without a session means Umami filtered the request as a bot.
    if (!res || !('sessionId' in res)) {
      console.warn(`[umami] ${name} was not recorded:`, res)
      return false
    }
    return true
  } catch (err) {
    console.warn(`[umami] ${name} failed:`, (err as Error).message)
    return false
  }
}
