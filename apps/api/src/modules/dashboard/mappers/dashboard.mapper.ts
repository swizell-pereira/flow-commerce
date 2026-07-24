/**
 * Dashboard responses are already shaped for the API — identity mapper kept
 * for symmetry with other domains and future enrichment (e.g. currency labels).
 */
export class DashboardMapper {
  static identity<T>(value: T): T {
    return value;
  }
}
