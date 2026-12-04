import { Agent, callable, type Connection } from "agents";
import { logInfo } from "./log.ts";

export interface AyAgentState {
  readonly sessions: number;
  readonly lastModel: string;
  readonly lastSeenAt: string | null;
}

export interface AyAgentStatus {
  readonly ok: true;
  readonly sessions: number;
  readonly env: string;
  readonly channel: string;
  readonly model: string;
  readonly lastSeenAt: string | null;
}

export class AyEdgeAgent extends Agent<Env, AyAgentState> {
  override initialState: AyAgentState = {
    sessions: 0,
    lastModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    lastSeenAt: null,
  };

  override validateStateChange(
    nextState: AyAgentState,
    _source: Connection | "server",
  ): void {
    if (!Number.isInteger(nextState.sessions) || nextState.sessions < 0) {
      throw new Error("sessions must be a non-negative integer");
    }
    if (
      typeof nextState.lastModel !== "string" ||
      nextState.lastModel.length === 0
    ) {
      throw new Error("lastModel must be a non-empty string");
    }
  }

  override onStateUpdate(
    state: AyAgentState,
    source: Connection | "server",
  ): void {
    logInfo("agent.state_updated", {
      sessions: state.sessions,
      lastModel: state.lastModel,
      source: source === "server" ? "server" : "connection",
    });
  }

  @callable()
  ping(): AyAgentStatus {
    const now = new Date().toISOString();
    const nextSessions = this.state.sessions + 1;
    this.setState({
      sessions: nextSessions,
      lastModel: this.env.AY_AI_MODEL,
      lastSeenAt: now,
    });
    return {
      ok: true,
      sessions: nextSessions,
      env: this.env.AY_EDGE_ENV,
      channel: this.env.AY_RELEASE_CHANNEL,
      model: this.env.AY_AI_MODEL,
      lastSeenAt: now,
    };
  }

  @callable()
  async summarize(prompt: string): Promise<{ model: string; output: unknown }> {
    const trimmed = prompt.trim();
    if (trimmed.length === 0 || trimmed.length > 4096) {
      throw new Error("prompt must be between 1 and 4096 characters");
    }
    const model = this.env.AY_AI_MODEL;
    const output = await this.env.AI.run(model, {
      messages: [
        {
          role: "system",
          content: "You are the ay-edge concise technical assistant.",
        },
        { role: "user", content: trimmed },
      ],
      max_tokens: 256,
    });
    this.setState({
      sessions: this.state.sessions + 1,
      lastModel: model,
      lastSeenAt: new Date().toISOString(),
    });
    return { model, output };
  }

  override async onRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname.endsWith("/status")) {
      return Response.json(this.ping());
    }
    return Response.json({
      ok: true,
      agent: "AyEdgeAgent",
      state: this.state,
      env: this.env.AY_EDGE_ENV,
      channel: this.env.AY_RELEASE_CHANNEL,
    });
  }
}
