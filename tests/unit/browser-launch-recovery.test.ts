import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { launchMock, existsSyncMock, executablePathMock } = vi.hoisted(() => ({
  launchMock: vi.fn(),
  existsSyncMock: vi.fn(),
  executablePathMock: vi.fn(() => "/missing/ms-playwright/chromium"),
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

function fakeBrowser() {
  return {
    on: vi.fn(),
    close: vi.fn(async () => {}),
  };
}

describe("launchEngine failure recovery", () => {
  beforeEach(() => {
    existsSyncMock.mockReset();
    launchMock.mockReset();
  });

  afterEach(async () => {
    await browserManager.close();
    vi.restoreAllMocks();
  });

  it("retries a real launch after the cooldown once missing binaries are installed", async () => {
    const browser = fakeBrowser();
    launchMock.mockResolvedValue(browser);
    existsSyncMock.mockReturnValue(false);

    await expect(browserManager.launchEngine("chromium")).rejects.toThrow(
      "npx playwright install chromium",
    );
    expect(launchMock).not.toHaveBeenCalled();

    existsSyncMock.mockReturnValue(true);
    await expect(browserManager.launchEngine("chromium")).rejects.toThrow(
      "npx playwright install chromium",
    );
    expect(launchMock).not.toHaveBeenCalled();

    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61_000);

    await expect(browserManager.launchEngine("chromium")).resolves.toBe(browser);
    expect(launchMock).toHaveBeenCalledTimes(1);
  });
});
