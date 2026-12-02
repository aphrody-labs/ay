import rawRegistry from "./registry.generated.json";

export interface PublicSkill {
  readonly name: string;
  readonly type: string;
  readonly description: string;
  readonly url: string;
  readonly path: string;
  readonly category: string;
  readonly digest: string;
  readonly referenceCount: number;
}

export interface PublicPlugin {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly kind: string;
  readonly dynamic: boolean;
  readonly abiVersion: number;
  readonly path: string;
  readonly license: string;
  readonly description: string;
}

export interface PublicPackage {
  readonly name: string;
  readonly version: string;
  readonly path: string;
  readonly description: string;
  readonly license: string;
  readonly private: boolean;
  readonly exports: readonly string[];
}

export interface PublicTemplate {
  readonly id: string;
  readonly title: string;
  readonly surface: string;
  readonly description: string;
  readonly language: string;
  readonly command: string;
  readonly snippet: string;
}

export interface PublicRegistryPayload {
  readonly $schema: string;
  readonly schemaVersion: string;
  readonly version: string;
  readonly generatedBy: string;
  readonly repository: string;
  readonly endpoints: {
    readonly agentSkillsIndex: string;
    readonly publicRegistry: string;
    readonly health: string;
    readonly agent: string;
  };
  readonly counts: {
    readonly skills: number;
    readonly plugins: number;
    readonly dynamicPlugins: number;
    readonly packages: number;
    readonly templates: number;
  };
  readonly skills: readonly PublicSkill[];
  readonly plugins: readonly PublicPlugin[];
  readonly packages: readonly PublicPackage[];
  readonly templates: readonly PublicTemplate[];
}

export const PUBLIC_REGISTRY: PublicRegistryPayload = rawRegistry;

export function filterPublicRegistry(
  params: URLSearchParams,
): Record<string, unknown> {
  const section = (params.get("section") ?? "all").trim().toLowerCase();
  const q = (params.get("q") ?? params.get("query") ?? "").trim().toLowerCase();
  const category = (params.get("category") ?? "").trim().toLowerCase();
  const rawLimit = params.get("limit");
  const parsedLimit = rawLimit !== null ? Number(rawLimit) : Number.NaN;
  const limit =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.floor(parsedLimit)
      : undefined;

  if (!q && !category && limit === undefined && section === "all") {
    return PUBLIC_REGISTRY as unknown as Record<string, unknown>;
  }

  const matches = (...fields: string[]): boolean => {
    if (!q) return true;
    return fields.join(" ").toLowerCase().includes(q);
  };

  const skills = PUBLIC_REGISTRY.skills.filter(
    (s) =>
      (!category || s.category.toLowerCase() === category) &&
      matches(s.name, s.description, s.category, s.path),
  );
  const plugins = PUBLIC_REGISTRY.plugins.filter((p) =>
    matches(p.id, p.name, p.description, p.kind, p.path),
  );
  const packages = PUBLIC_REGISTRY.packages.filter((p) =>
    matches(p.name, p.description, p.path, p.exports.join(" ")),
  );
  const templates = PUBLIC_REGISTRY.templates.filter((t) =>
    matches(t.id, t.title, t.surface, t.description, t.command),
  );

  const slice = <T>(items: readonly T[]): readonly T[] =>
    limit === undefined ? items : items.slice(0, limit);

  if (section === "summary") {
    return {
      $schema: PUBLIC_REGISTRY.$schema,
      version: PUBLIC_REGISTRY.version,
      generatedBy: PUBLIC_REGISTRY.generatedBy,
      repository: PUBLIC_REGISTRY.repository,
      endpoints: PUBLIC_REGISTRY.endpoints,
      counts: PUBLIC_REGISTRY.counts,
    };
  }
  if (section === "skills")
    return { count: skills.length, skills: slice(skills) };
  if (section === "plugins")
    return { count: plugins.length, plugins: slice(plugins) };
  if (section === "packages")
    return { count: packages.length, packages: slice(packages) };
  if (section === "templates")
    return { count: templates.length, templates: slice(templates) };

  return {
    ...PUBLIC_REGISTRY,
    counts: {
      skills: skills.length,
      plugins: plugins.length,
      dynamicPlugins: plugins.filter((p) => p.dynamic).length,
      packages: packages.length,
      templates: templates.length,
    },
    skills: slice(skills),
    plugins: slice(plugins),
    packages: slice(packages),
    templates: slice(templates),
  };
}
