import {
  fetchDepartments,
  fetchOfficialResources,
  fetchProblemStatements,
  fetchSections,
} from '../services/api';
import type {
  AcademicDepartment,
  AcademicSection,
  EventSettings,
  OfficialResource,
  ProblemStatement,
} from '../types/database';

const STORAGE_PREFIX = 'mepco_techsprint_ref_v1:';
const FRESH_TTL_MS = 60_000;

interface CacheEntry<T> {
  value: T;
  updatedAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

function readFromStorage<T>(key: string): CacheEntry<T> | null {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return null;
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.updatedAt !== 'number' || !('value' in parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeToStorage<T>(key: string, entry: CacheEntry<T>): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
    window.localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function removeFromStorage(key: string): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
    window.localStorage.removeItem(`${STORAGE_PREFIX}${key}`);
  } catch {
    // Ignore
  }
}

function getCachedValue<T>(key: string, fallback: T): T {
  const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (mem) return mem.value;
  const stored = readFromStorage<T>(key);
  if (stored) {
    memoryCache.set(key, stored);
    return stored.value;
  }
  return fallback;
}

function setCachedValue<T>(key: string, value: T): T {
  const entry: CacheEntry<T> = { value, updatedAt: Date.now() };
  memoryCache.set(key, entry);
  writeToStorage(key, entry);
  return value;
}

function loadWithCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  forceRefresh = false
): Promise<T> {
  const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (!forceRefresh && mem && Date.now() - mem.updatedAt < FRESH_TTL_MS) {
    return Promise.resolve(mem.value);
  }

  const inflight = inflightRequests.get(key) as Promise<T> | undefined;
  if (inflight) return inflight;

  const request = fetcher()
    .then((fresh) => setCachedValue(key, fresh))
    .finally(() => {
      inflightRequests.delete(key);
    });

  inflightRequests.set(key, request);
  return request;
}

export function getCachedProblems(fallback: ProblemStatement[]): ProblemStatement[] {
  return getCachedValue('problems', fallback);
}

export function loadProblems(forceRefresh = false): Promise<ProblemStatement[]> {
  return loadWithCache('problems', fetchProblemStatements, forceRefresh);
}

export function getCachedResources(fallback: OfficialResource[]): OfficialResource[] {
  return getCachedValue('resources', fallback);
}

export function loadResources(forceRefresh = false): Promise<OfficialResource[]> {
  return loadWithCache('resources', fetchOfficialResources, forceRefresh);
}

export function getCachedDepartments(fallback: AcademicDepartment[]): AcademicDepartment[] {
  return getCachedValue('departments', fallback);
}

export function loadDepartments(forceRefresh = false): Promise<AcademicDepartment[]> {
  return loadWithCache('departments', fetchDepartments, forceRefresh);
}

export function getCachedSections(fallback: AcademicSection[]): AcademicSection[] {
  return getCachedValue('sections', fallback);
}

export function loadSections(forceRefresh = false): Promise<AcademicSection[]> {
  return loadWithCache('sections', fetchSections, forceRefresh);
}

export function getCachedEventSettings(): EventSettings | null {
  return getCachedValue<EventSettings | null>('event_settings', null);
}

export function setCachedEventSettings(settings: EventSettings | null): void {
  if (settings) {
    setCachedValue('event_settings', settings);
  }
}

export function invalidateReferenceCache(
  key?: 'problems' | 'resources' | 'departments' | 'sections' | 'event_settings'
): void {
  if (key) {
    memoryCache.delete(key);
    inflightRequests.delete(key);
    removeFromStorage(key);
    return;
  }
  for (const k of ['problems', 'resources', 'departments', 'sections', 'event_settings']) {
    memoryCache.delete(k);
    inflightRequests.delete(k);
    removeFromStorage(k);
  }
}
