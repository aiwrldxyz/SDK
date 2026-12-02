/**
 * Where the AIWRLD Agent OS desktop app keeps its daemon: one owner-only folder, `~/Library/Application Support/AIWRLD` on a Mac
 * (or `$AIWRLD_HOME`), holding the Unix socket `aiwrld.sock` and the access token `token`. A folder whose socket path would pass
 * the 104-byte limit on `sun_path` gets its socket in a short hashed folder under the temp directory, the same way the daemon
 * picks it.
 *
 * @module
 */
import { createHash } from "node:crypto";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

export interface DaemonPathInputs {
  env?: NodeJS.ProcessEnv;
  home?: string;
  tmp?: string;
}

export interface DaemonPaths {
  /** The app's folder. */
  home: string;
  /** The daemon's Unix socket. */
  socket: string;
  /** The file holding the 64-hex-character access token. */
  token: string;
}

/** The Agent OS folder: `$AIWRLD_HOME`, else `~/Library/Application Support/AIWRLD`. */
export function daemonHome({ env = process.env, home = homedir() }: DaemonPathInputs = {}): string {
  return env.AIWRLD_HOME || path.join(home, "Library", "Application Support", "AIWRLD");
}

/** The daemon's socket and token paths. */
export function daemonPaths(inputs: DaemonPathInputs = {}): DaemonPaths {
  const dir = daemonHome(inputs);
  const direct = path.join(dir, "aiwrld.sock");
  let socket = direct;
  if (Buffer.byteLength(direct) > 100) {
    const tmp = inputs.tmp ?? tmpdir();
    const base = tmp.length < 40 ? tmp : "/tmp";
    socket = path.join(base, "aiwrld-" + createHash("sha256").update(dir).digest("hex").slice(0, 12), "s");
  }
  return { home: dir, socket, token: path.join(dir, "token") };
}
