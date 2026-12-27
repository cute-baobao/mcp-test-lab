import { endpoint } from "./common.js";
import { day, due, owner } from "./daily.js";
import { check, Notice, fp, renew, probe, pair, safe } from "./oauth.js";

type Session = ReturnType<typeof pair>;
export class Lab {
  dailyTime: string;
  history: { time: number; refresh: string; list: string; detail: string }[];
  lastDay: string | null;
  logs: {
    id: number;
    time: number;
    action: string;
    message: string;
    kind: string;
  }[];
  busy: boolean;
  mode: string;
  lead: number;
  interval: number;
  next: number;
  session: Session | null;
  persist: boolean;
  seq: number;
  constructor(
    public vault: {
      setPassword: (value: string) => unknown;
      getPassword?: () => string | null | undefined | Promise<string | null>;
      deleteCredential?: () => unknown;
    } | null = null,
    public api: {
      renew: (session: Session) => Promise<{
        status: number;
        code?: string | null;
        data?: Record<string, unknown>;
      }>;
      probe: (session: Session) => Promise<number>;
    } = { renew, probe },
    public store: ReturnType<
      typeof import("./daily.js").dailyStore
    > | null = null,
  ) {
    this.dailyTime = "09:00";
    this.history = [];
    this.lastDay = null;

    this.logs = [];
    this.busy = false;
    this.mode = "manual";
    this.lead = 30;
    this.interval = 30;
    this.next = 0;
    this.session = null;
    this.persist = false;
    this.seq = 0;
  }
  log(action: string, message: string, kind = "ok") {
    this.logs.unshift({
      id: ++this.seq,
      time: Date.now(),
      action,
      message,
      kind,
    });
    this.logs.length = Math.min(120, this.logs.length);
  }
  view() {
    const s = this.session;
    return {
      busy: this.busy,
      mode: this.mode,
      lead: this.lead,
      interval: this.interval,
      next: this.next,
      persist: this.persist,
      logs: this.logs,
      dailyTime: this.dailyTime,
      history: this.history,
      session: s && {
        resource: s.resource,
        auth: "oauth",
        transport: "http",
        protocol: s.protocol,
        demo: s.demo,
        scope: s.scope,
        generation: s.generation,
        issued: s.issued,
        expires: s.expires,
        rtExpires: s.rtExpires,
        access: fp(s.at),
        refresh: fp(s.rt),
      },
    };
  }
  async run<T>(action: string, fn: () => Promise<T>, pauseOnError = true) {
    check(!this.busy, "已有操作正在进行");
    this.busy = true;
    try {
      return await fn();
    } catch (e) {
      if (!pauseOnError) throw e;
      if (this.mode !== "daily") {
        this.mode = "manual";
        this.next = 0;
      }
      this.log(
        action,
        safe(e) + (this.mode === "daily" ? "" : " · 自动任务已暂停"),
        "err",
      );
      throw e;
    } finally {
      this.busy = false;
    }
  }
  async save() {
    if (!this.persist) return;
    try {
      await this.writeVault();
    } catch (error) {
      this.persist = false;
      throw error;
    }
  }
  async writeVault() {
    try {
      check(this.vault, "Keychain unavailable.");
      await this.vault.setPassword(JSON.stringify(this.session));
    } catch {
      throw new Notice(
        "钥匙串写入失败，当前凭证仍在内存中。请检查钥匙串权限后重试保存",
      );
    }
  }
  async enablePersistence() {
    check(
      this.session &&
        !this.session.demo &&
        new URL(this.session.resource).protocol === "https:" &&
        new URL(this.session.token).protocol === "https:",
      "仅可保存 HTTPS OAuth 授权",
    );
    await this.writeVault();
    this.persist = true;
    this.saveDaily();
    this.log("钥匙串", "当前会话已保存，可在同一端口恢复");
  }
  async connect(s: Session, persist = false) {
    check(!this.session, "请先断开当前连接");
    this.session = s;
    this.persist = false;
    this.log(
      "授权",
      s.demo
        ? "模拟授权成功 · 访问令牌有效期 45 秒"
        : "已获得独立授权 · " + s.scope,
    );
    if (persist && !s.demo) await this.enablePersistence();
  }
  saveDaily() {
    if (!this.persist || !this.session || !this.store) return;
    this.store.write({
      owner: owner(this.session),
      enabled: this.mode === "daily",
      time: this.dailyTime,
      next: this.next,
      last: this.lastDay,
      history: this.history,
    });
  }
  async resume() {
    const config = this.store?.read();
    if (!config?.enabled) return;
    await this.restore(config);
  }
  async restore(config = this.store?.read()) {
    check(!this.session, "请先断开当前连接");
    const data = await this.vault?.getPassword?.();
    check(data, "当前端口没有已保存的会话");
    const s = JSON.parse(data);
    check(
      !s.demo &&
        s.at &&
        endpoint(s.resource).protocol === "https:" &&
        endpoint(s.token, { query: true }).protocol === "https:" &&
        endpoint(s.issuer || s.resource).origin === new URL(s.token).origin,
      "记录格式错误",
    );
    if (config?.owner === owner(s)) {
      this.dailyTime = config.time;
      this.lastDay = config.last;
      this.history = config.history
        .slice(0, 30)
        .map((row: Lab["history"][number]) => ({
          ...row,
          refresh: row.refresh === "检查中" ? "中断" : row.refresh,
          list: row.list === "检查中" ? "中断" : row.list,
        }));
      if (config.enabled) {
        this.mode = "daily";
        this.next = due(
          config.time,
          Date.now(),
          config.last,
          config.next <= Date.now(),
        );
      }
    }
    this.session = s;
    this.persist = true;
    this.log("恢复", "已载入钥匙串会话，请验证连接");
  }
  async disconnect({ forget = false } = {}) {
    this.mode = "manual";
    this.next = 0;
    this.saveDaily();
    if (forget) {
      check(this.vault?.deleteCredential, "Keychain unavailable.");
      await this.vault.deleteCredential();
    }
    this.history = [];
    this.lastDay = null;
    this.dailyTime = "09:00";
    this.session = null;
    this.persist = false;
    this.log(
      "断开",
      forget
        ? "当前端口的钥匙串记录已清除"
        : "本地连接已断开，已保存的会话仍可恢复",
      "info",
    );
  }
  schedule() {
    if (this.mode === "daily") return;
    if (this.mode === "early") {
      const expires = this.session?.expires;
      check(expires != null, "Missing token expiry.");
      this.next = expires - this.lead * 1000;
      return;
    }
    this.next =
      this.mode === "reactive" ? Date.now() + this.interval * 1000 : 0;
  }
  policy({
    mode,
    lead,
    interval,
    dailyTime = this.dailyTime,
  }: {
    mode?: string;
    lead?: number;
    interval?: number;
    dailyTime?: string;
  }) {
    check(
      this.session &&
        typeof mode === "string" &&
        ["manual", "early", "reactive", "daily"].includes(mode),
      "请先连接",
    );
    check(
      typeof lead === "number" &&
        Number.isInteger(lead) &&
        lead >= 1 &&
        lead <= 3600 &&
        typeof interval === "number" &&
        Number.isInteger(interval) &&
        interval >= 5 &&
        interval <= 3600,
      "提前量 1–3600 秒，探测间隔 5–3600 秒",
    );
    check(mode === "manual" || this.session.rt, "未提供刷新令牌，请重新授权");
    if (mode === "early")
      check(
        this.session.expires !== null &&
          lead * 1000 < this.session.expires - this.session.issued,
        "提前量必须小于令牌有效期",
      );
    if (mode === "daily") {
      this.next = due(dailyTime, Date.now(), this.lastDay);
      this.dailyTime = dailyTime;
    }
    Object.assign(this, { mode, lead, interval });
    this.schedule();
    this.saveDaily();
    this.log(
      "策略",
      {
        manual: "只手动刷新",
        daily: "每日 " + this.dailyTime + " 刷新并检查 MCP",
        early: "到期前 " + lead + " 秒刷新",
        reactive: "每 " + interval + " 秒只读探测，遇 401 刷新",
      }[mode]!,
      "info",
    );
  }
  async accept(r: Awaited<ReturnType<Lab["api"]["renew"]>>) {
    const old = this.session;
    check(old, "请先连接");
    const s = pair(old, r);
    this.session = s;
    await this.save();
    const changed = s.rt !== old.rt && s.at !== old.at;
    this.log(
      "刷新 #" + s.generation,
      fp(old.rt) +
        " → " +
        fp(s.rt) +
        (changed ? " · 双令牌已更新" : " · 未完全轮换"),
      changed ? "ok" : "info",
    );
    // Non-rotating refresh tokens are valid. Strict tests check rotation separately.
    check(
      s.scope.split(/\s+/).sort().join(" ") ===
        old.scope.split(/\s+/).sort().join(" "),
      "刷新后 scope 发生变化",
    );
    if (this.mode === "early")
      check(
        s.expires !== null && s.expires - Date.now() > this.lead * 1000,
        "新令牌有效期过短，请调低提前量",
      );
    this.schedule();
  }
  async rotate(strict = false) {
    const previous = this.session;
    check(previous?.rt, "未提供刷新令牌，请重新授权");
    await this.accept(await this.api.renew(previous));
    if (strict)
      check(
        previous.rt !== this.session?.rt && previous.at !== this.session?.at,
        "令牌未全部更新，已保留最近一次签发结果",
      );
  }
  async verify(reactive = false) {
    check(this.session, "请先连接");
    let status = await this.api.probe(this.session);
    if (status === 401 && reactive) {
      this.log("探测", "401 · 开始刷新，随后重试一次", "info");
      await this.rotate();
      status = await this.api.probe(this.session);
    }
    check(status === 200, "访问令牌被拒绝 · HTTP " + status);
    this.log("MCP", "HTTP 200 · 已验证 " + fp(this.session.at));
    this.schedule();
  }
  async inspectDaily() {
    const start = Date.now();
    const row = { time: start, refresh: "检查中", list: "未执行", detail: "" };
    this.history = [row, ...this.history].slice(0, 30);
    this.lastDay = day(start);
    if (this.mode === "daily")
      this.next = due(this.dailyTime, start, this.lastDay);
    // Mark the day before consuming a single-use refresh token.
    this.saveDaily();
    try {
      await this.rotate();
      row.refresh = "通过";
      row.list = "检查中";
      await this.verify();
      row.list = "通过";
      this.log("每日巡检", "Refresh 和 MCP 均通过");
    } catch (e) {
      if (row.refresh === "检查中") row.refresh = "失败";
      else row.list = "失败";
      row.detail = safe(e);
      this.log("每日巡检", row.detail, "err");
    } finally {
      this.saveDaily();
    }
  }
  async tick() {
    if (
      this.mode === "daily" &&
      this.session &&
      !this.busy &&
      this.next &&
      Date.now() >= this.next
    ) {
      const today = due(this.dailyTime, Date.now(), this.lastDay, true);
      if (today > Date.now()) {
        this.next = today;
        return;
      }
      return this.run("每日巡检", async () => {
        try {
          await this.inspectDaily();
        } catch (e) {
          this.mode = "manual";
          this.next = 0;
          throw new Notice("无法保存巡检记录，请检查本地目录权限");
        }
      });
    }
    if (!this.session || this.busy || !this.next || Date.now() < this.next)
      return;
    await this.run("自动任务", async () => {
      if (this.mode === "early") await this.rotate();
      await this.verify(this.mode === "reactive");
    });
  }
  async action(
    name: string,
    opts: {
      confirm?: boolean;
      count?: number;
      mode?: string;
      lead?: number;
      interval?: number;
      dailyTime?: string;
    } = {},
  ) {
    check(this.session, "请先连接");
    if (name === "dailyCheck") return this.inspectDaily();
    if (name === "policy") return this.policy(opts);
    if (name === "probe") return this.verify(this.mode === "reactive");
    if (name === "refresh") {
      await this.rotate();
      return this.verify();
    }
    check(
      ["replay", "race", "chain"].includes(name) && opts.confirm === true,
      "请确认使用独立测试授权",
    );
    const old = this.session;
    check(old.rt, "未提供刷新令牌，请重新授权");
    if (name === "chain") {
      check(opts.count === 3 || opts.count === 10, "请选择 3 或 10 轮");
      for (let i = 0; i < opts.count; i++) {
        await this.rotate(true);
        await this.verify();
      }
      this.log("连续轮换", opts.count + " 轮通过，每轮都验证了新令牌");
      return;
    }
    if (name === "replay") {
      await this.rotate(true);
      const rejected = await this.api.renew(old);
      check(
        rejected.status === 400 && rejected.code === "invalid_grant",
        "旧刷新令牌未返回预期的 400 invalid_grant · HTTP " + rejected.status,
      );
      this.log("旧令牌", "HTTP 400 · invalid_grant");
    } else {
      const settled = await Promise.allSettled([
        this.api.renew(old),
        this.api.renew(old),
      ]);
      const responses = settled
        .filter((x) => x.status === "fulfilled")
        .map((x) => x.value);
      const winners = responses.filter((r) => r.status === 200);
      check(
        winners.length === 1,
        "并发刷新成功 " + winners.length + " 次，授权状态不确定，请重新授权",
      );
      await this.accept(winners[0]);
      check(
        responses.some((r) => r.status === 400 && r.code === "invalid_grant"),
        "未确认另一请求返回 invalid_grant",
      );
      this.log("并发刷新", "HTTP 200 + 400 · 仅签发一次");
    }
    await this.verify();
    // Some issuers invalidate the entire grant on reuse. Check the new RT too.
    await this.rotate();
    await this.verify();
    this.log("验证完成", "后续刷新和只读调用均成功");
  }
}
