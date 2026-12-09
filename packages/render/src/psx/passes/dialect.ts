// Which way a WebGPU backend stores render attachments, read off the
// adapter it describes (the frame's sample-flip law, per Dawn dialect).
/** The pair-eleven v-flip law, per DAWN BACKEND DIALECT — measured, then
 * corrected, by two machines: attachments store TOP-DOWN on Metal
 * (40 px when flipped, 140,826 mirror-class when not), and the first
 * Linux CI run (Dawn/SwiftShader-**Vulkan**) mirrored 149,812 under the
 * Metal law — the Vulkan dialect stores bottom-up like GL, so it needs
 * NO flip. The earlier attempt MEASURED the store order at boot with a
 * scissor-cleared 1x2 target; that probe got Metal wrong: three
 * normalises the scissor rect AND the readback's row order away from
 * raw texture storage, so it measured two conventions I had to assume
 * instead of the one thing I wanted to know. The adapter's own
 * description is the ground truth (Dawn names its backend there:
 * "Metal"/"D3D12" for the top-down dialects, "Vulkan" for bottom-up);
 * unknown descriptions keep the Metal-era law, the one with a golden
 * pair behind it. */
/** adapter, patiently: loaded SwiftShader runners answer requestAdapter
 * with null INTERMITTENTLY (the CI pair-eleven skipped while its own
 * adapter print succeeded minutes earlier), and a null here would
 * silently default the flip law to Metal's — recursion because the
 * harness lint (noAwaitInLoops) shaped every wait in this codebase */
async function retryAdapter(
  gpu:
    | {
        requestAdapter?: () => Promise<unknown>;
      }
    | undefined,
  tries: number
): Promise<{ info?: Record<string, string> } | null> {
  const adapter = (await gpu?.requestAdapter?.()) as {
    info?: Record<string, string>;
  } | null;
  if (adapter || tries <= 0) {
    return adapter;
  }
  await new Promise((resolve) => {
    setTimeout(resolve, 200);
  });
  return retryAdapter(gpu, tries - 1);
}

export async function dialectFlip(): Promise<boolean> {
  const gpu = (
    globalThis as unknown as {
      navigator?: {
        gpu?: {
          requestAdapter?: () => Promise<{
            info?: {
              description?: string;
              vendor?: string;
              architecture?: string;
              device?: string;
            };
          } | null>;
        };
      };
    }
  ).navigator?.gpu;
  // the adapter is intermittently NULL on loaded SwiftShader runners
  // (the CI's pair-eleven skip despite the same browser printing its
  // info moments before), and a null here would silently default the
  // law to Metal's — retry like the pages do, and only then decide
  const adapter = await retryAdapter(gpu, 5);
  // every field, not just description: Dawn often leaves description
  // empty and states the truth in vendor/architecture/device (the
  // runner's adapter POST shows which field SwiftShader lands in)
  const info = adapter?.info;
  const desc =
    `${info?.description ?? ""} ${info?.vendor ?? ""} ${info?.architecture ?? ""} ${info?.device ?? ""}`.toLowerCase();
  return !/vulkan|swiftshader|llvmpipe/.test(desc);
}
