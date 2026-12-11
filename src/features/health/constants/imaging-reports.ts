export type ImagingReport = {
  id: string;
  name: string;
  reportDate: string;
  location: string;
  fileName: string;
  fileUri: string;
  notes?: string;
};

export type ImagingSortOrder = "newest" | "oldest";

export function isValidImagingDate(value: string): boolean {
  // Strict calendar validation
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(value + "T00:00:00.000Z");

  return Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}

export function formatImagingDate(value: string): string {
  if (!isValidImagingDate(value)) {
    return value;
  }

  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function sortImagingReports(
  reports: ImagingReport[],
  order: ImagingSortOrder,
): ImagingReport[] {
  const next = [...reports];

  next.sort((left, right) => {
    const leftTime = new Date(left.reportDate).getTime();
    const rightTime = new Date(right.reportDate).getTime();

    return order === "newest" ? rightTime - leftTime : leftTime - rightTime;
  });

  return next;
}

export function getMostRecentImagingDate(
  reports: ImagingReport[],
): string | null {
  if (reports.length === 0) {
    return null;
  }

  const newest = sortImagingReports(reports, "newest")[0];
  return newest.reportDate;
}
