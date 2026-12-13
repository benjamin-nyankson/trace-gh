import { describe, expect, it } from 'vitest';
import { coarseUserAgentLabel } from './user-agent.js';

// Synthetic, shortened user-agent strings.
const UA = {
  chromeAndroid:
    'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  edgeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
  safariIpad:
    'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  safariIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  chromeIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
  firefoxMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.0; rv:133.0) Gecko/20100101 Firefox/133.0',
  samsung:
    'Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36',
};

describe('coarseUserAgentLabel', () => {
  it('names the browser and system only', () => {
    expect(coarseUserAgentLabel(UA.chromeAndroid)).toBe('Chrome on Android');
    expect(coarseUserAgentLabel(UA.edgeWindows)).toBe('Edge on Windows');
    expect(coarseUserAgentLabel(UA.safariIpad)).toBe('Safari on iPadOS');
    expect(coarseUserAgentLabel(UA.safariIphone)).toBe('Safari on iOS');
    expect(coarseUserAgentLabel(UA.chromeIos)).toBe('Chrome on iOS');
    expect(coarseUserAgentLabel(UA.firefoxMac)).toBe('Firefox on macOS');
  });

  it('never keeps the device model or versions', () => {
    const label = coarseUserAgentLabel(UA.samsung);
    expect(label).toBe('Samsung Internet on Android');
    expect(label).not.toMatch(/SM-|\d/);
  });

  it('returns null when nothing is recognised', () => {
    expect(coarseUserAgentLabel(undefined)).toBeNull();
    expect(coarseUserAgentLabel('')).toBeNull();
    expect(coarseUserAgentLabel('curl/8.0')).toBeNull();
  });
});
