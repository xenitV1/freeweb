import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { launchMock, existsSyncMock, executablePathMock } = vi.hoisted(() => ({
  launchMock: vi.fn(),
  existsSyncMock: vi.fn(),
  executablePathMock: vi.fn(() => "/installed/chromium"),
}));

vi.mock("node:fs", () => ({
  existsSync: existsSyncMock,
}));

vi.mock("playwright", () => ({
  chromium: { launch: launchMock, executablePath: executablePathMock },
  firefox: { launch: launchMock, executablePath: executablePathMock },
  webkit: { launch: launchMock, executablePath: executablePathMock },
}));

import { browserManager } from "../../src/browser.js";

function fakePage() {
  return {
    addInitScript: vi.fn(async () => {}),
    goto: vi.fn(async () => null),
    close: vi.fn(async () => {}),
  };
}

function fakeContext() {
  const pages: ReturnType<typeof fakePage>[] = [];
  return {
    pages,
    addInitScript: vi.fn(async () => {}),
    newPage: vi.fn(async () => {
      const page = fakePage();
      pages.push(page);
      return page;
    }),
    close: vi.fn(async () => {}),
  };
}

function fakeBrowser() {
  const created: ReturnType<typeof fakeContext>[] = [];
  return {
    created,
    on: vi.fn(),
    close: vi.fn(async () => {}),
    newContext: vi.fn(async () => {
      const ctx = fakeContext();
      created.push(ctx);
      return ctx;
    }),
  };
}

describe("concurrent context creation", () => {
  beforeEach(() => {
    existsSyncMock.mockReset().mockReturnValue(true);
    launchMock.mockReset();
  });

  afterEach(async () => {
    await browserManager.close();
    vi.restoreAllMocks();
  });

  it("shares one context when the same context id is opened in parallel", async () => {
    const browser = fakeBrowser();
    launchMock.mockResolvedValue(browser);

    const [first, second] = await Promise.all([
      browserManager.openPage("shared-op"),
      browserManager.openPage("shared-op"),
    ]);

    expect(browser.newContext).toHaveBeenCalledTimes(1);
    expect(browser.created).toHaveLength(1);
    expect(browser.created[0].pages).toHaveLength(2);
    expect(first).not.toBe(second);
    expect(first).toBe(browser.created[0].pages[0]);
    expect(second).toBe(browser.created[0].pages[1]);

    await browserManager.closeContext("shared-op");
    expect(browser.created.every((ctx) => ctx.close.mock.calls.length === 1)).toBe(true);
  });
});
