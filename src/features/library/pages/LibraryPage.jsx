import {
  ArrowRightOutlined,
  BankOutlined,
  BookOutlined,
  BranchesOutlined,
  BranchesOutlined as BranchesOutlinedAlias,
  CreditCardOutlined,
  DollarOutlined,
  ExperimentOutlined,
  EnvironmentOutlined,
  FolderOpenOutlined,
  HeartFilled,
  HeartOutlined,
  FileTextOutlined,
  ClockCircleOutlined,
  CalendarOutlined,
  RightOutlined,
  ReadOutlined,
  RocketOutlined,
  SolutionOutlined,
  TeamOutlined,
  TrophyOutlined,
  UnlockOutlined,
  LockOutlined,
  StarOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";

import { useEffect, useMemo, useRef, useState, useContext } from "react";
import { useLocation } from "react-router-dom";
import { Empty, Spin } from "antd";
import {
  getCareerLibraryCategoriesByStream,
  getCareerLibraryDetails,
  getCareerLibraryNext,
  getCareerLibraryStreams,
} from "../../../api/careerLibraryApi";
import { Country, State } from "country-state-city";
import { careerLibrary, palette } from "../../../data/careermapData";
import { ModuleScreen, PageHero, Text } from "../../../components/ui";
import { useAppState } from "../../../state/AppStateContext";
import {
  PremiumGate,
  UnlockRedirectModal,
  usePortalNavigation,
} from "../../portal/components/portalPageShared";
import { checkModuleAccess, startPreview, } from "../../../api/moduleAccessApi";
import { getDashboard } from "../../../api/dashboardApi";
import { getInstitutes, getInstituteFilters } from "../../../api/instituteApi";
import { useScrollToTopOnChange } from "../../../shared/useScrollToTopOnChange";
import { sanitizeHtml } from "../../../utils/sanitizeHtml";

import { formatDate as formatSharedDate } from "../../../utils/format";
const streamIcons = {
  Science: <ExperimentOutlined />,
  Commerce: <CreditCardOutlined />,
  "Arts & Humanities": <BookOutlined />,
  Vocational: <BranchesOutlined />,
  Neutral: <BranchesOutlined />,
};

function stripHtml(value) {
  if (!value) return "";
  return String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function extractListItems(html) {
  if (!html) return [];
  const matches = String(html).match(/<li[^>]*>([\s\S]*?)<\/li>/g) || [];
  if (matches.length > 0) {
    return matches.map((li) => stripHtml(li)).filter(Boolean);
  }
  const plain = stripHtml(html);
  return plain ? [plain] : [];
}
function toList(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (!value) return [];
  return [value];
}

function getItemTitle(item) {
  return (
    item?.title ||
    item?.name ||
    item?.subcategory?.title ||
    item?.secondcategory?.name ||
    item?.category?.title ||
    item?.path ||
    item?.examname ||
    item?.pathName ||
    `Item ${item?.id ?? ""}`.trim()
  );
}
function getDetailTitle(detail) {
  return (
    detail?.subcategory?.title ||
    detail?.secondcategory?.name ||
    detail?.category?.title ||
    `Career Detail ${detail?.id ?? ""}`.trim()
  );
}

function getDetailDescription(detail) {
  return stripHtml(
    detail?.description ||
    detail?.overview ||
    detail?.subcategory?.description ||
    detail?.secondcategory?.description ||
    detail?.category?.description ||
    detail?.subcategory?.specialization ||
    detail?.secondcategory?.specialization ||
    detail?.category?.specialization ||
    ""
  );
}

function getStreamIcon(streamName) {
  const normalized = String(streamName || "").toLowerCase();
  if (normalized.includes("science")) return "flask-outline";
  if (normalized.includes("commerce")) return "calculator-outline";
  if (normalized.includes("arts")) return "color-palette-outline";
  if (normalized.includes("vocational")) return "hammer-outline";
  return "layers-outline";
}

function getStreamTone(streamName) {
  const normalized = String(streamName || "").toLowerCase();
  if (normalized.includes("science")) return palette.blue;
  if (normalized.includes("commerce")) return palette.green;
  if (normalized.includes("arts")) return palette.orange;
  if (normalized.includes("vocational")) return palette.pink;
  return palette.purple;
}

function getStepIcon(type, item) {
  const title = getItemTitle(item).toLowerCase();
  if (type === "category") {
    return title.includes("medical") || title.includes("science")
      ? "medical-outline"
      : "folder-open-outline";
  }
  if (type === "second") {
    return title.includes("education") || title.includes("study")
      ? "school-outline"
      : "albums-outline";
  }
  if (type === "sub") {
    return title.includes("detail") || title.includes("career")
      ? "sparkles-outline"
      : "document-text-outline";
  }
  return "chevron-forward";
}

function normalizeStreamItem(item, index = 0) {
  const fallback =
    careerLibrary.streams[index % careerLibrary.streams.length] ||
    careerLibrary.streams[0];
  const title =
    item?.name ||
    item?.title ||
    item?.streamName ||
    item?.label ||
    fallback?.name ||
    `Stream ${index + 1}`;
  return {
    id: item?.id ?? item?.streamId ?? index + 1,
    name: title,
    desc: stripHtml(
      item?.description || item?.desc || item?.about || fallback?.desc || ""
    ),
    icon: getStreamIcon(title),
    tone: getStreamTone(title),
    image: item?.image || null,
    raw: item,
  };
}

function normalizeStepItem(item, index = 0, type = "category") {
  const title = getItemTitle(item) || `Item ${index + 1}`;
  return {
    id:
      item?.id ??
      item?.categoryId ??
      item?.secondCategoryId ??
      item?.subCategoryId ??
      `${type}-${index}`,
    name: title,
    description: stripHtml(
      item?.description ||
      item?.desc ||
      item?.about ||
      item?.specialization ||
      item?.path ||
      ""
    ),
    coverImage: item?.coverImage || null,
    icon: getStepIcon(type, item),
    tone: palette.primary,
    raw: item,
  };
}

function normalizeSalaryRanges(value) {
  if (Array.isArray(value)) {
    return value
      .filter(Boolean)
      .map((salary) =>
        typeof salary === "string" ? { label: salary } : salary
      );
  }
  if (!value) return [];
  if (typeof value === "string") return [{ label: value }];
  return [{ label: String(value) }];
}

function normalizeTextItems(value) {
  return toList(value)
    .flatMap((item) => {
      if (!item) return [];
      if (typeof item === "string") return [stripHtml(item)];
      return [
        stripHtml(
          item?.name ||
          item?.title ||
          item?.examname ||
          item?.label ||
          item?.value ||
          ""
        ),
      ];
    })
    .filter(Boolean);
}

function normalizeCareerPathItems(value) {
  return toList(value).map((item, index) => {
    if (typeof item === "string") {
      return {
        id: `careerpath-${index}`,
        pathName: item,
        path: { pathtype: item },
        graduation: "",
        aftergraduation: "",
        afterpostgraduation: "",
        anyother: "",
        raw: item,
      };
    }

    return {
      id: item?.id ?? `careerpath-${index}`,
      pathName:
        item?.pathName ||
        item?.path?.pathtype ||
        item?.pathtype ||
        item?.name ||
        `Path ${index + 1}`,
      path: item?.path || (item?.pathtype ? { pathtype: item.pathtype } : null),
      stream: stripHtml(item?.stream || ""),
      graduation: stripHtml(item?.graduation || ""),
      aftergraduation: stripHtml(item?.aftergraduation || ""),
      afterpostgraduation: stripHtml(item?.afterpostgraduation || ""),
      anyother: stripHtml(item?.anyother || ""),
      raw: item,
    };
  });
}

function normalizeInstituteItems(value) {
  return toList(value).map((item, index) => {
    if (typeof item === "string") {
      return {
        id: `institution-${index}`,
        name: item,
        state: "",
        city: "",
        country: "",
        logo: null,
        location: item,
        isTop: false,
        raw: item,
      };
    }
    const city = item?.city || "";
    const state = item?.state || item?.stateName || item?.province || item?.region || "";
    const country = item?.countruy || item?.country || "";
    const location =
      [city, state, country].filter(Boolean).join(", ") ||
      item?.location ||
      "Location not available";
    return {
      id: item?.id ?? `institution-${index}`,
      name: item?.name || "Unnamed Institute",
      state,
      city,
      country, // ← now stored so the filter can use it
      location,
      logo: item?.logo || null,
      isTop: Boolean(item?.is_top ?? item?.isTop),
      raw: item,
    };
  });
}

function normalizeCountryName(value = "") {
  return String(value).trim().toLowerCase();
}

function formatSalaryAmount(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return String(value ?? "");
  return new Intl.NumberFormat("en-IN").format(numericValue);
}

function formatSalaryRange(salary) {
  if (!salary) return "Salary not available";
  const currency = salary?.currency || "";
  if (salary?.minSalary != null && salary?.maxSalary != null) {
    return `${salary.profession ? salary.profession + " - " : ""}${currency} ${formatSalaryAmount(salary.minSalary)} L to ${currency} ${formatSalaryAmount(salary.maxSalary)} L /annum`;
  }
  if (salary?.label || salary?.value) return salary.label || salary.value;
  return "Salary not available";
}

function getMediaType(url) {
  if (!url) return null;
  const clean = String(url).split("?")[0].toLowerCase();
  if (/\.(mp4|webm|mov|ogg)$/.test(clean)) return "video";
  if (/\.(gif)$/.test(clean)) return "gif";
  if (/\.(jpg|jpeg|png|webp|svg)$/.test(clean)) return "image";
  return "image"; // fallback
}

function SectionCard({ icon, title, subtitle, children, id, className = "" }) {
  return (
    <section id={id} className={`scroll-mt-4 rounded-[24px] border border-[#f0e4e2] bg-white shadow-sm ${className}`}>
      <div className="flex items-start gap-3 border-b border-[#f7eeec] px-5 py-4">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#fdf0ee] text-[#9a2119]">
          {icon}
        </div>
        <div className="min-w-0">
          <h2 className="m-0 text-[18px] font-black text-[#1a0a09]">{title}</h2>
          {subtitle ? (
            <p className="m-0 mt-1 text-[12px] leading-5 text-[#8f7d79]">{subtitle}</p>
          ) : null}
        </div>
      </div>
      <div className="px-5 py-5 text-[#000000]" style={{ color: "#000000", WebkitTextFillColor: "#000000" }}>{children}</div>
    </section>
  );
}

function MediaBanner({ media, title, onBack }) {
  if (!media) return null;
  const type = getMediaType(media);

  return (
    <div className="relative overflow-hidden rounded-[24px] border border-[#f0e4e2] shadow-sm h-56 sm:h-72">
      {type === "video" ? (
        <video src={media} className="h-full w-full object-cover" autoPlay muted loop playsInline />
      ) : (
        <img src={media} alt={title} className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />
      )}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-6 py-5">
        <div className="flex items-center gap-3">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-white/20 text-white backdrop-blur transition hover:bg-white/30"
            >
              <ArrowRightOutlined className="rotate-180" />
            </button>
          ) : null}
          <div>
            <h2
              className="m-0 text-2xl font-black"
              style={{
                color: "#ffff",
                WebkitTextFillColor: "#ffff",
                textShadow: "0 1px 3px rgba(0,0,0,0.3)",
              }}
            >
              {title}
            </h2>
            <p
              className="m-0 mt-1 text-sm font-bold"
              style={{
                color: "#ffff",
                WebkitTextFillColor: "#ffff",
                textShadow: "0 1px 2px rgba(0,0,0,0.3)",
              }}
            >
              Career detail view.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
function DetailPill({ icon, label, tone = "#9a2119", className = "" }) {
  return (
    <div className={`inline-flex items-center gap-2 rounded-full border border-[#f0e4e2] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#4f4347] ${className}`}>
      <span className="text-[12px]" style={{ color: tone }}>
        {icon}
      </span>
      <span>{label}</span>
    </div>
  );
}

function formatDetailEducation(item) {
  const parts = [
    item?.subcategory?.description,
    item?.subcategory?.specialization,
    item?.subcategory?.importandt_facts,
    item?.secondcategory?.description,
    item?.secondcategory?.specialization,
    item?.secondcategory?.importandt_facts,
    item?.category?.description,
    item?.category?.specialization,
    item?.category?.importandt_facts,
    item?.education,
    item?.qualification,
    item?.studyPath,
    item?.about,
    item?.overview,
    item?.description,
    item?.detail,
  ];
  return parts.map(stripHtml).filter(Boolean).join("\n");
}

function normalizeDetailItem(item, index = 0, sourceItem = null) {
  // A real detail record names itself through its subcategory / second category / category. A
  // placeholder built from the opened item (a category with no detail records) takes that item's
  // own name instead of "Career Detail <id>".
  const relationTitle =
    item?.subcategory?.title ||
    item?.secondcategory?.name ||
    item?.category?.title ||
    "";
  const title =
    relationTitle ||
    (sourceItem ? getItemTitle(sourceItem) : "") ||
    getDetailTitle(item) ||
    `Career Detail ${index + 1}`;
  return {
    id: item?.id ?? sourceItem?.id ?? `${title}-${index}`,
    title,
    description: stripHtml(
      item?.description ||
      sourceItem?.description ||
      ""
    ),
    overview: stripHtml(
      item?.overview ||
      item?.description ||
      item?.about ||
      item?.detail ||
      sourceItem?.overview ||
      sourceItem?.description ||
      ""
    ),
    path: normalizeTextItems(
      item?.path ||
      item?.careerPath ||
      item?.careerpaths ||
      item?.careerPaths ||
      item?.steps ||
      sourceItem?.path ||
      sourceItem?.steps
    ),
    education: formatDetailEducation(item || sourceItem),
    exams: normalizeTextItems(
      item?.entranceexams ||
      item?.entranceExams ||
      item?.exams ||
      item?.exam ||
      sourceItem?.entranceexams ||
      sourceItem?.entranceExams ||
      sourceItem?.exams ||
      []
    ),
    jobs: toList(
      item?.jobs ||
      item?.jobScope ||
      item?.job_scope ||
      sourceItem?.jobs ||
      sourceItem?.jobScope ||
      []
    ),
    salary: stripHtml(item?.salary || item?.salaryRange || sourceItem?.salary || ""),
    salaryRanges: normalizeSalaryRanges(
      item?.salaryRanges ||
      item?.salary_ranges ||
      sourceItem?.salaryRanges ||
      []
    ),
    careerpaths: normalizeCareerPathItems(
      item?.careerpaths ||
      item?.careerPaths ||
      item?.careerPath ||
      sourceItem?.careerpaths ||
      sourceItem?.careerPaths ||
      sourceItem?.careerPath ||
      []
    ),
    specializationList: extractListItems(item?.specialization || sourceItem?.specialization),
    specializationHtml: item?.specialization || sourceItem?.specialization || "",
    importantFactorList: extractListItems(item?.important_factor || sourceItem?.important_factor),
    importantFactorHtml: item?.important_factor || sourceItem?.important_factor || "",  descriptions: Array.isArray(item?.descriptions)
      ? item.descriptions
          .map((entry, entryIndex) => ({
            id: entry?.id ?? `${title}-description-${entryIndex}`,
            title: stripHtml(entry?.title || `Description ${entryIndex + 1}`),
            description: stripHtml(entry?.description || ""),
            descriptionHtml: entry?.description || "",
            sortOrder: Number.isFinite(Number(entry?.sortOrder)) ? Number(entry.sortOrder) : entryIndex,
          }))
          .filter((entry) => entry.title || entry.description)
          .sort((a, b) => a.sortOrder - b.sortOrder)
      : [],
    media: item?.media || sourceItem?.media || "",
    institutes: normalizeInstituteItems(
      item?.institutions ||
      item?.institutes ||
      item?.topInstitutes ||
      item?.colleges ||
      sourceItem?.institutions ||
      sourceItem?.institutes ||
      []
    ),
    raw: item,
  };
}

function getFallbackNextItems(type, item) {
  const title = getItemTitle(item);
  if (type === "stream") {
    return (careerLibrary.categories[title] || []).map((category, index) =>
      normalizeStepItem({ id: `${title}-${category}`, name: category }, index, "category")
    );
  }
  if (type === "category") {
    return (careerLibrary.programs[title] || []).map((program, index) =>
      normalizeStepItem({ id: `${title}-${program}`, name: program }, index, "second")
    );
  }
  if (type === "second") {
    return (careerLibrary.specializations[title] || []).map((subCategory, index) =>
      normalizeStepItem({ id: `${title}-${subCategory}`, name: subCategory }, index, "sub")
    );
  }
  if (type === "sub") {
    const detail = careerLibrary.details[title];
    return detail ? [normalizeDetailItem(detail, 0, item)] : [];
  }
  return [];
}

const STREAM_ORDER = [
  "science",
  "commerce",
  "artsandhumanities",
  "neutral",
  "competitive",
  "vocational",
  "Career Clusters"
].map(normalizeStreamKey);

function normalizeStreamKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");
}

function sortStreamsByPriority(items) {
  return [...items].sort((a, b) => {
    const aIndex = STREAM_ORDER.indexOf(normalizeStreamKey(a.name));
    const bIndex = STREAM_ORDER.indexOf(normalizeStreamKey(b.name));
    const aRank = aIndex === -1 ? STREAM_ORDER.length : aIndex;
    const bRank = bIndex === -1 ? STREAM_ORDER.length : bIndex;
    return aRank - bRank;
  });
}

function normalizeStreamItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return sortStreamsByPriority(
      careerLibrary.streams.map((item, index) => normalizeStreamItem(item, index))
    );
  }
  return sortStreamsByPriority(
    items.map((item, index) => normalizeStreamItem(item, index))
  );
}

function normalizeStepItems(items, type) {
  if (!Array.isArray(items) || items.length === 0) return [];
  return items.map((item, index) => normalizeStepItem(item, index, type));
}

function normalizeDetailItems(items, sourceItem) {
  if (!Array.isArray(items) || items.length === 0) {
    return sourceItem ? [normalizeDetailItem(sourceItem, 0, sourceItem)] : [];
  }
  return items.map((item, index) => normalizeDetailItem(item, index, sourceItem));
}

// The archive pages in order, from the stream list down to a career's details.
const ARCHIVE_LEVEL_RANK = { streams: 0, categories: 1, secondcategory: 2, subcategory: 3, details: 4 };

// crumbs: [{ label, onClick }] after "Career Archive". Every crumb but the last (the page shown)
// is a link to its own page.
function LibraryBreadcrumb({ crumbs, onOpenArchive }) {
  const parts = crumbs.filter((crumb) => crumb?.label);

  // The opened item can be the same as its parent (a category with no detail records), which
  // repeated its name twice in a row.
  for (let i = parts.length - 1; i > 0; i -= 1) {
    if (parts[i].label === parts[i - 1].label) parts.splice(i, 1);
  }

  if (!parts.length) return null;

  const linkClass =
    "cursor-pointer border-0 bg-transparent p-0 text-xs text-muted transition-colors hover:text-brand hover:underline";

  return (
    <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
      <button type="button" onClick={onOpenArchive} className={linkClass}>
        Career Archive
      </button>
      {parts.map((part, index) => {
        const isCurrent = index === parts.length - 1;
        return (
          <span key={`${part.label}-${index}`} className="flex items-center gap-1.5">
            <RightOutlined className="text-[10px] opacity-40" />
            {isCurrent || !part.onClick ? (
              <span
                className={isCurrent ? "font-semibold text-brand" : ""}
                aria-current={isCurrent ? "page" : undefined}
              >
                {part.label}
              </span>
            ) : (
              <button type="button" onClick={part.onClick} className={linkClass}>
                {part.label}
              </button>
            )}
          </span>
        );
      })}
    </nav>
  );
}

function getDetailDescriptionSections(detail) {
  if (Array.isArray(detail?.descriptions) && detail.descriptions.length > 0) {
    return detail.descriptions;
  }
  const fallbackDescriptionHtml = getDetailDescriptionHtml(detail);
  return fallbackDescriptionHtml
    ? [{ id: "description-0", title: "Description", descriptionHtml: fallbackDescriptionHtml }]
    : [];
}
function getDetailDescriptionHtml(detail) {
  return (
    detail?.description ||
    detail?.overview ||
    detail?.subcategory?.description ||
    detail?.secondcategory?.description ||
    detail?.category?.description ||
    detail?.subcategory?.specialization ||
    detail?.secondcategory?.specialization ||
    detail?.category?.specialization ||
    ""
  );
}
function SectionHeader({ icon, title }) {
  return (
    <div className="flex items-center gap-2 border-b border-[#f0e4e2] px-5 py-3">
      <span className="text-sm text-[#9a2119]">{icon}</span>
      <span className="text-[10px] font-black uppercase tracking-widest text-[#1a0a09]">
        {title}
      </span>
    </div>
  );
}
function InstituteFilterGroup({ scope, region, badge, emptyText, showLocationFilter = true }) {
  const [filter, setFilter] = useState("all");
  const [country, setCountry] = useState("India");
  const [state, setState] = useState("");
  const [institutes, setInstitutes] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [otherStates, setOtherStates] = useState(null);
  const requestIdRef = useRef(0);
  const pageSize = 12;

  // Start again from page 1 (and drop the state) whenever the scope or region
  // changes, so a reused component never asks for a page that no longer exists.
  const scopeKey = [scope.categoryId, scope.secondcategoryId, scope.subcategoryId, region].join("|");
  const [prevScopeKey, setPrevScopeKey] = useState(scopeKey);
  if (prevScopeKey !== scopeKey) {
    setPrevScopeKey(scopeKey);
    setPage(1);
    setState("");
  }

  const india = Country.getCountryByCode("IN");
  const states = State.getStatesOfCountry(india.isoCode);

  // Unique states pulled from the API data for institutes outside India
  const otherCountryStates = useMemo(() => {
    if (otherStates) return otherStates;
    const seen = new Set();
    const result = [];
    institutes.forEach((i) => {
      if (normalizeCountryName(i.country) === "india") return;
      if (!i.state || seen.has(i.state)) return;
      seen.add(i.state);
      result.push(i.state);
    });
    return result;
  }, [institutes, otherStates]);

  // State options for institutes outside India come from the API, not the current page
  useEffect(() => {
    if (!showLocationFilter || country !== "Other") {
      setOtherStates(null);
      return undefined;
    }
    let active = true;
    getInstituteFilters({
      excludeCountry: "india",
      categoryId: scope.categoryId,
      secondcategoryId: scope.secondcategoryId,
      subcategoryId: scope.subcategoryId,
      type: filter === "govt" ? "Govt" : filter === "private" ? "Pvt" : "",
    })
      .then((result) => {
        if (active) setOtherStates(result.states.map((s) => s.state));
      })
      .catch(() => {
        if (active) setOtherStates(null);
      });
    return () => { active = false; };
  }, [scope.categoryId, scope.secondcategoryId, scope.subcategoryId, country, filter, showLocationFilter]);

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    let active = true;
    setLoading(true);
    setError("");
    getInstitutes({
      ...scope,
      page,
      limit: pageSize,
      region,
      ...(showLocationFilter
        ? country === "India"
          ? { country: "india" }
          : { excludeCountry: "india" }
        : {}),
      state: state || "",
      type: filter === "govt" ? "Govt" : filter === "private" ? "Pvt" : "",
    })
      .then((result) => {
        if (!active || requestId !== requestIdRef.current) return;
        setInstitutes(result.items || []);
        setPagination(result.pagination || null);
      })
      .catch((fetchError) => {
        if (!active || requestId !== requestIdRef.current) return;
        setInstitutes([]);
        setPagination(null);
        setError(fetchError?.response?.data?.message || "Unable to load institutes.");
      })
      .finally(() => {
        if (active && requestId === requestIdRef.current) setLoading(false);
      });
    return () => { active = false; };
  }, [scope.categoryId, scope.secondcategoryId, scope.subcategoryId, region, country, state, filter, page, showLocationFilter]);

  const totalItems = Number(pagination?.total ?? pagination?.totalCount ?? 0);
  const totalPages = Math.max(1, Number(pagination?.totalPages || Math.ceil(totalItems / pageSize) || 1));

  const filtered = institutes;

  return (
    <div>
      <div className="mb-3 flex gap-3">
        {showLocationFilter && (
          <>
            <select
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setState("");
                setPage(1);
              }}
              className="border rounded px-3 py-2"
            >
              <option value="India">India</option>
              <option value="Other">Other</option>
            </select>

            <select
              value={state}
              onChange={(e) => { setState(e.target.value); setPage(1); }}
              className="border rounded px-3 py-2"
            >
              <option value="">Select State</option>

              {country === "India" &&
                states.map((s) => (
                  <option key={s.isoCode} value={s.name}>
                    {s.name}
                  </option>
                ))}

              {country === "Other" &&
                otherCountryStates.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
            </select>
          </>
        )}

        {["all", "govt", "private"].map((f) => (
          <button
            key={f}
            onClick={() => { setFilter(f); setPage(1); }}
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              filter === f
                ? "filter-pill-selected !bg-[#9a2119] !text-white"
                : "filter-pill-unselected"
            }`}
          >
            {f === "govt" ? "Government" : f === "private" ? "Private" : "All"}
          </button>
        ))}
      </div>
      {loading ? <p className="text-sm text-gray-500">Loading institutes…</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {!loading && filtered.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((inst) => (
            <InstituteCard key={inst.id} inst={inst} badge={badge} />
          ))}
        </div>
      ) : !loading && !error ? (
        <p className="text-sm text-gray-400">{emptyText}</p>
      ) : null}
      {totalPages > 1 && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2" aria-label="Institute pages">
          <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={loading || page <= 1} aria-label="Previous page" className="h-9 w-9 rounded-full border border-[#d7c3bc] text-lg font-bold text-[#9a2119] disabled:opacity-40">‹</button>
          <span className="px-1 text-xs font-semibold text-[#6d514b]">Page {page} of {totalPages}</span>
          <button type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={loading || page >= totalPages} aria-label="Next page" className="h-9 w-9 rounded-full border border-[#d7c3bc] text-lg font-bold text-[#9a2119] disabled:opacity-40">›</button>
        </div>
      )}
    </div>
  );
}

// ─── InstituteCard ────────────────────────────────────────────────────────────
function InstituteCard({ inst, badge }) {
  const isOdisha = badge === "Odisha";
  const logo = inst?.logo || null;
  const [logoFailed, setLogoFailed] = useState(false);
  const rawUrl = String(inst?.url || inst?.website || inst?.raw?.url || "").trim();
  const url = rawUrl ? (/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`) : null;
  const urlLabel = url ? url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "") : "";
  const admissionProcess = inst?.admissionProcess || inst?.raw?.admission_process || null;
  const tentativeDate = inst?.tentativeDate
    || (inst?.raw?.tentative_date ? formatSharedDate(new Date(inst.raw.tentative_date)) : null);
  const stateName = inst?.state || inst?.raw?.state || "";
  const isGovt = String(inst?.type || inst?.raw?.institute_type || "").toLowerCase().includes("gov");

  return (
    <div className="group relative overflow-hidden rounded-[24px] border border-[#f0e4e2] bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-[#d7c3bc] hover:shadow-lg hover:shadow-[#9a2119]/10">
      <div className="flex items-center justify-between gap-3 border-b border-[#f7eeec] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${isGovt ? "bg-[#2f9367]" : "bg-[#c9a11d]"}`} />
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#a5847c]">
            {isGovt ? "Government" : "Private"}
          </span>
        </div>
        {badge ? (
         <span
  className={`rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
    isOdisha ? "bg-[#eaf7ef] text-[#2f9367]" : "bg-[#fdf0ee] text-[#9a2119]"
  }`}
>
  {badge}
</span>
        ) : null}
      </div>

      <div className={`flex items-start gap-3 px-4 py-4 ${url ? "pr-12" : ""}`}>
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[18px] border border-[#f0e4e2] bg-[#fffaf8]">
          {logo && !logoFailed ? (
            <img
              src={logo}
              alt={inst.name}
              className="h-full w-full object-contain p-1"
              onError={() => setLogoFailed(true)}
            />
          ) : (
            <BankOutlined className="text-[20px] text-[#9a2119]" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="m-0 line-clamp-2 text-[16px] font-black leading-snug text-[#1a0a09]">
            {inst.name}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {stateName ? (
              <DetailPill icon={<EnvironmentOutlined />} label={stateName} tone="#0f8a7c" />
            ) : null}
            {inst.city ? (
              <DetailPill icon={<ReadOutlined />} label={inst.city} tone="#9a2119" />
            ) : null}
          </div>
        </div>
      </div>

      {admissionProcess || tentativeDate ? (
      <div className="grid gap-3 border-t border-[#f7eeec] px-4 py-4 sm:grid-cols-2">
        {admissionProcess ? (
          <div className="rounded-[16px] bg-[#fff8f4] px-3 py-2.5">
            <p className="m-0 text-[10px] font-bold uppercase tracking-[0.18em] text-[#b8837e]">
              Admission Via
            </p>
            <p className="m-0 mt-1 text-[12px] font-semibold text-[#1a0a09]">{admissionProcess}</p>
          </div>
        ) : null}
        {tentativeDate ? (
          <div className="rounded-[16px] bg-[#f7fbff] px-3 py-2.5">
            <p className="m-0 text-[10px] font-bold uppercase tracking-[0.18em] text-[#6c88a8]">
              Tentative Date
            </p>
            <p className="m-0 mt-1 text-[12px] font-semibold text-[#1a0a09]">{tentativeDate}</p>
          </div>
        ) : null}
      </div>
      ) : null}

      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          title={urlLabel}
          aria-label={`Open ${inst.name} website`}
          className="absolute bottom-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#fdf0ee] text-[14px] text-[#9a2119] transition hover:translate-x-0.5 hover:bg-[#9a2119] hover:text-white"
        >
          <ArrowRightOutlined />
        </a>
      ) : null}
    </div>
  );
}

// True when the URL / navigation state asks the archive to open a specific page
// (global search, Career Bee, shared link) instead of the stream list.
function hasArchiveDeepLink(loc) {
  const params = new URLSearchParams(loc?.search || "");
  return Boolean(
    loc?.state?.searchItem ||
    ["type", "id", "title", "career", "search", "streamId", "stream", "categoryId", "secondCategoryId", "subCategoryId"]
      .some((key) => params.get(key))
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function LibraryPage() {
  const { isUnlocked, registerFreeDetailAccess, savedCareers, toggleSavedCareer, dashboardData } =
    useAppState();
  const { location, goToDashboard, navigate } = usePortalNavigation();

  const [currentLevel, setCurrentLevel] = useState("streams");
  useScrollToTopOnChange(currentLevel);
  const currentLevelRef = useRef(currentLevel);
  currentLevelRef.current = currentLevel;
  const [selectedCountry, setSelectedCountry] = useState("India");
const [selectedState, setSelectedState] = useState("");
const [indiaStates, setIndiaStates] = useState([]);
  const [selectedStream, setSelectedStream] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedSecondCategory, setSelectedSecondCategory] = useState(null);
  const [selectedSubCategory, setSelectedSubCategory] = useState(null);
  const [selectedDetailSource, setSelectedDetailSource] = useState(null);
  const skipArchiveHistoryRef = useRef(false);
  const archiveHistoryReadyRef = useRef(false);

  const [streamItems, setStreamItems] = useState(normalizeStreamItems([]));
  const [categories, setCategories] = useState([]);
  const [secondCategories, setSecondCategories] = useState([]);
  const [subCategories, setSubCategories] = useState([]);
  const [details, setDetails] = useState([]);

  const [detailReturnLevel, setDetailReturnLevel] = useState("streams");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [unlockModalItem, setUnlockModalItem] = useState(null);

  const pageLocation = useLocation();
  // While a search link is being resolved, hide the stream list so the user goes
  // straight to the requested page instead of seeing Streams first.
  const [deepLinkPending, setDeepLinkPending] = useState(() => hasArchiveDeepLink(pageLocation));
  const accessStatus = pageLocation.state?.accessStatus || "preview";
  const [moduleStatus, setModuleStatus] = useState(accessStatus);
  const [resolvedCareerModuleId, setResolvedCareerModuleId] = useState(null);
  const CAREER_LIBRARY_MODULE_ID =
    pageLocation.state?.moduleId ||
    pageLocation.state?.searchItem?.moduleId ||
    dashboardData?.modules?.find((module) =>
      ["career archive", "career library"].includes(
        String(module?.title || "").trim().toLowerCase().replace(/\s+/g, " ")
      )
    )?.id ||
    resolvedCareerModuleId;

  const [previewSessionId, setPreviewSessionId] = useState(null);

  const [previewRemaining, setPreviewRemaining] = useState(0);

  const [previewExpired, setPreviewExpired] = useState(false);
  const hasSubscriptionAccess = accessStatus === "unlocked";

  const instituteScope = useMemo(() => ({
    categoryId: selectedCategory?.id || selectedSecondCategory?.categoryId || selectedSubCategory?.categoryId || selectedDetailSource?.categoryId || "",
    secondcategoryId: selectedSecondCategory?.id || selectedSubCategory?.secondcategoryId || selectedDetailSource?.secondcategoryId || "",
    subcategoryId: selectedSubCategory?.id || selectedDetailSource?.subcategoryId || "",
  }), [selectedCategory?.id, selectedSecondCategory?.id, selectedSubCategory?.id, selectedDetailSource?.categoryId, selectedDetailSource?.secondcategoryId, selectedDetailSource?.subcategoryId]);

  useEffect(() => {
    if (CAREER_LIBRARY_MODULE_ID) return;

    let active = true;
    getDashboard()
      .then((response) => {
        const modules = response?.data?.modules || response?.modules || [];
        const careerModule = modules.find((module) =>
          ["career archive", "career library"].includes(
            String(module?.title || "").trim().toLowerCase().replace(/\s+/g, " ")
          )
        );
        if (active && careerModule?.id) setResolvedCareerModuleId(careerModule.id);
      })
      .catch((err) => console.warn("Unable to resolve Career Archive module:", err));

    return () => { active = false; };
  }, [CAREER_LIBRARY_MODULE_ID]);

  useEffect(() => {
    if (pageLocation.state?.fromGlobalSearch) {
      archiveHistoryReadyRef.current = false;
      return;
    }
    if (!archiveHistoryReadyRef.current) return;
    const makeSnapshot = () => ({
      level: currentLevel,
      country: selectedCountry,
      state: selectedState,
      stream: selectedStream,
      category: selectedCategory,
      secondCategory: selectedSecondCategory,
      subCategory: selectedSubCategory,
      detailSource: selectedDetailSource,
      detailReturnLevel,
    });
    const currentSnapshot = makeSnapshot();

    if (skipArchiveHistoryRef.current) {
      skipArchiveHistoryRef.current = false;
      return;
    }

    const previousSnapshot =
      window.history.state?.careerArchiveSnapshot ||
      window.history.state?.usr?.careerArchiveSnapshot;
    if (JSON.stringify(previousSnapshot) === JSON.stringify(currentSnapshot)) return;

    // Keep selection and API updates within a level out of browser history.
    const replaceCurrentStep = previousSnapshot?.level === currentSnapshot.level;
    const writeState = replaceCurrentStep ? window.history.replaceState : window.history.pushState;
    // The levels of this tab's archive entries up to this one, so a breadcrumb link can go back
    // to its page (see openArchiveCrumb).
    const previousTrail = Array.isArray(window.history.state?.careerArchiveTrail)
      ? window.history.state.careerArchiveTrail
      : [];
    const trail = replaceCurrentStep
      ? [...previousTrail.slice(0, -1), currentLevel]
      : [...previousTrail, currentLevel];
    writeState.call(
      window.history,
      { ...window.history.state, careerArchiveSnapshot: currentSnapshot, careerArchiveTrail: trail },
      "",
      window.location.href
    );
  // One browser history entry per visible archive level.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLevel]);

  useEffect(() => {
    if (pageLocation.state?.fromGlobalSearch) {
      archiveHistoryReadyRef.current = false;
      return;
    }
    const initialSnapshot = {
      level: currentLevel,
      country: selectedCountry,
      state: selectedState,
      stream: selectedStream,
      category: selectedCategory,
      secondCategory: selectedSecondCategory,
      subCategory: selectedSubCategory,
      detailSource: selectedDetailSource,
      detailReturnLevel,
    };
    window.history.replaceState(
      { ...window.history.state, careerArchiveSnapshot: initialSnapshot, careerArchiveTrail: [currentLevel] },
      "",
      window.location.href
    );
    archiveHistoryReadyRef.current = true;

    const restoreArchiveSnapshot = (event) => {
      const snapshot =
        event.state?.careerArchiveSnapshot ||
        event.state?.usr?.careerArchiveSnapshot;
      if (!snapshot) return;
      if (snapshot.level === currentLevelRef.current) {
        window.history.back();
        return;
      }
      skipArchiveHistoryRef.current = true;
      setCurrentLevel(snapshot.level || "streams");
      setSelectedCountry(snapshot.country || "India");
      setSelectedState(snapshot.state || "");
      setSelectedStream(snapshot.stream || null);
      setSelectedCategory(snapshot.category || null);
      setSelectedSecondCategory(snapshot.secondCategory || null);
      setSelectedSubCategory(snapshot.subCategory || null);
      setSelectedDetailSource(snapshot.detailSource || null);
      setDetailReturnLevel(snapshot.detailReturnLevel || "streams");
    };

    window.addEventListener("popstate", restoreArchiveSnapshot);
    return () => window.removeEventListener("popstate", restoreArchiveSnapshot);
  // The initial entry is replaced once; later snapshots are pushed by the effect above.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
useEffect(() => {

  if (selectedCountry === "India") {

    const india = Country.getCountryByCode("IN");

    const states = State.getStatesOfCountry(india.isoCode);

    setIndiaStates(states);

  } else {

    setIndiaStates([]);

  }

}, [selectedCountry]);
  useEffect(() => {
    let active = true;

    async function loadStreams() {
      try {
        setLoading(true);
        setError("");
        const response = await getCareerLibraryStreams();
        const items = Array.isArray(response?.data) ? response.data : [];
        if (!active) return;
        setStreamItems(normalizeStreamItems(items));
      } catch (_fetchError) {
        if (active) {
          setError("Unable to load streams right now.");
          setStreamItems(normalizeStreamItems([]));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadStreams();
    return () => { active = false; };
  }, []);
  // One interval for the whole countdown (not re-created every second); the
  // state updater stays pure and the expiry side effects run in their own effect.
  const previewRunning = previewRemaining > 0;
  const previewWasRunningRef = useRef(false);
  useEffect(() => {
    if (!previewRunning) return undefined;
    const timer = setInterval(() => {
      setPreviewRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [previewRunning]);

  useEffect(() => {
    if (previewRemaining > 0) {
      previewWasRunningRef.current = true;
      return;
    }
    if (!previewWasRunningRef.current) return;
    previewWasRunningRef.current = false;
    setPreviewExpired(true);
    setUnlockModalItem({
      title: "Preview Expired",
      description:
        "Your free Career Archive access has already been used. Subscribe to unlock .",
    });
  }, [previewRemaining]);

  // Leaving a career detail page ends its preview countdown. Otherwise the old timer kept running
  // and ran out while the NEXT detail page was open, locking a page whose own preview had barely
  // started. (A timer that has already expired stays expired: the page is locked as before.)
  const previousLevelRef = useRef(currentLevel);
  useEffect(() => {
    if (previousLevelRef.current === "details" && currentLevel !== "details") {
      previewWasRunningRef.current = false; // so no "Preview Expired" popup for the page we just left
      setPreviewRemaining(0);
      setPreviewSessionId(null);
    }
    previousLevelRef.current = currentLevel;
  }, [currentLevel]);

  useEffect(() => {
    async function loadAccess() {
      if (!CAREER_LIBRARY_MODULE_ID) return;
      try {
        const result = await checkModuleAccess(
          CAREER_LIBRARY_MODULE_ID
        );

        if (result.allowed) {
          setModuleStatus(result.mode);

          if (result.mode === "preview") {
            setPreviewExpired(false);
          }
        }
      } catch (err) {
        // access check failed; keep default state
      }
    }

    loadAccess();
  }, [CAREER_LIBRARY_MODULE_ID]);

  // Handle deep-linking from Global Search or direct URL params
  useEffect(() => {
    const searchParams = new URLSearchParams(pageLocation.search);
    const searchItem = pageLocation.state?.searchItem;

    const type = searchParams.get("type") || searchItem?.type || "";
    const id =
      searchParams.get("id") ||
      searchParams.get("subCategoryId") ||
      searchParams.get("secondCategoryId") ||
      searchParams.get("categoryId") ||
      searchParams.get("streamId") ||
      searchItem?.id ||
      "";
    const title =
      searchParams.get("title") ||
      searchParams.get("career") ||
      searchParams.get("search") ||
      searchItem?.title ||
      "";
    const streamId = searchParams.get("streamId") || searchItem?.streamId || "";
    const categoryId = searchParams.get("categoryId") || searchItem?.categoryId || "";
    const secondCategoryId = searchParams.get("secondCategoryId") || searchItem?.secondCategoryId || "";

    if (!type && !id && !title) {
      setDeepLinkPending(false);
      return;
    }
    setDeepLinkPending(true);
    if (!CAREER_LIBRARY_MODULE_ID) {
      // Module id still resolving; don't hide the archive forever if it never arrives.
      const fallback = setTimeout(() => setDeepLinkPending(false), 10000);
      return () => clearTimeout(fallback);
    }

    let active = true;

    async function handleDeepLink() {
      try {
        setLoading(true);
        setError("");

        const normalizedType = String(type).toLowerCase();

        // A link (global search, shared URL) must pass the same check as a click. In preview the
        // server only starts a preview for categories marked free, so anything under a locked
        // category opens the unlock prompt instead of an empty page - and the institute lists on
        // it, which sit outside the content check, never show.
        // The global search bar checks module access right before navigating and passes the
        // result in state, so reuse it instead of a second round trip (the server still enforces
        // access on every content request).
        const navState = pageLocation.state || {};
        const freshSearchAccess =
          navState.fromGlobalSearch &&
          navState.searchItem &&
          // Only a check made moments ago counts (not one restored by Back/Forward or a reload).
          Number.isFinite(navState.accessCheckedAt) &&
          Date.now() - navState.accessCheckedAt < 30000 &&
          ["full", "preview"].includes(String(navState.accessStatus || "").toLowerCase()) &&
          String(navState.moduleId) === String(CAREER_LIBRARY_MODULE_ID);
        const access = freshSearchAccess
          ? { allowed: true, mode: String(navState.accessStatus).toLowerCase() }
          : await checkModuleAccess(CAREER_LIBRARY_MODULE_ID).catch(() => null);
        if (!active) return;
        if (access && access.allowed === false) {
          setUnlockModalItem({
            item: searchItem || { id, title, name: title },
            type: normalizedType,
            stay: true,
          });
          return;
        }
        if (access?.allowed) setModuleStatus(access.mode);
        const inPreview = access?.allowed ? access.mode === "preview" : moduleStatus === "preview";

        // Returns { ok, sessionId }. ok:false means it is locked (the prompt is already shown).
        async function previewGate(pageType, pageId) {
          if (!inPreview) return { ok: true, sessionId: undefined };
          const gateItem = searchItem || { id: pageId, title, name: title };
          // The prompt (opened by createPreviewSession when the server refuses) takes this shape.
          const promptItem = { item: gateItem, type: pageType, stay: true };
          const sessionId = await createPreviewSession(pageType, pageId, promptItem, { force: true });
          return sessionId ? { ok: true, sessionId } : { ok: false };
        }

        // Finds the real category record and its stream, the way tapping through Streams -> Category
        // does. A search hit only carries a few fields and no stream, so without this the page opened
        // with a bare stub (title "Career Detail <id>", no stream -> institute sections shown even for
        // Career Clusters, and none of the category's own content). Returns null if it can't be found.
        // Streams are fetched at most once per deep link (the page may not have loaded them yet).
        let streamsPromise = null;
        function loadStreamsOnce() {
          if (streamItems && streamItems.length > 0) return Promise.resolve(streamItems);
          if (!streamsPromise) {
            streamsPromise = getCareerLibraryStreams()
              .then((res) => normalizeStreamItems(Array.isArray(res?.data) ? res.data : []))
              .catch(() => []);
          }
          return streamsPromise;
        }
        async function findCategoryInStream(sid, catId) {
          try {
            const res = await getCareerLibraryCategoriesByStream(sid, CAREER_LIBRARY_MODULE_ID);
            const list = Array.isArray(res?.data) ? res.data : [];
            const found = list.find((c) => String(c?.id) === String(catId));
            return found ? { sid, list, found } : null;
          } catch {
            return null;
          }
        }
        async function resolveArchiveCategory(catId, hintStreamId) {
          if (!catId) return null;
          const streamsReady = loadStreamsOnce();
          let hit = hintStreamId ? await findCategoryInStream(hintStreamId, catId) : null;
          const streams = await streamsReady;
          if (!hit) {
            // No (or wrong) stream hint: ask every stream at once instead of one after another.
            const others = (streams || [])
              .map((s) => s?.id)
              .filter((sid) => sid !== undefined && sid !== null && sid !== "" && String(sid) !== String(hintStreamId));
            const results = await Promise.all(others.map((sid) => findCategoryInStream(sid, catId)));
            hit = results.find(Boolean) || null;
          }
          if (!hit) return null;
          const stream = (streams || []).find((s) => String(s?.id) === String(hit.sid));
          return {
            stream: stream || { id: hit.sid, name: searchItem?.metadata?.streamName || "" },
            categories: normalizeStepItems(hit.list, "category"),
            item: normalizeStepItems([hit.found], "category")[0],
          };
        }

        // A career / career-path search hit carries the id of the CAREER PATH itself, but the details
        // are stored under its parent (subcategory, else second category, else category). Opening
        // them with the career path's own id returned nothing - the empty "Career Detail <id>" page.
        // So these hits open their deepest parent instead (the title stays the searched one).
        const isPathLike = normalizedType === "career" || normalizedType === "careerpath";
        const parentSubId = searchParams.get("subCategoryId") || searchItem?.subCategoryId || "";

        // 1. Subcategory / Career Detail (Direct inner detail view)
        if (
          normalizedType === "subcategory" ||
          normalizedType === "sub" ||
          (isPathLike && parentSubId) ||
          (!isPathLike && (searchParams.get("subCategoryId") || searchParams.get("career")))
        ) {
          const targetId = isPathLike ? parentSubId : (id || searchParams.get("subCategoryId"));
          let detailData = null;

          // Gate on this career's own page; for a career path (which carries its parents' ids)
          // use the deepest known parent - the free/locked decision is per category anyway.
          let gateType = "sub";
          let gateId = targetId;
          if (normalizedType === "careerpath" || normalizedType === "career") {
            const parentSubId = searchParams.get("subCategoryId") || searchItem?.subCategoryId || "";
            if (parentSubId) {
              gateId = parentSubId;
            } else if (secondCategoryId) {
              gateType = "second";
              gateId = secondCategoryId;
            } else if (categoryId) {
              gateType = "category";
              gateId = categoryId;
            }
          }
          // Look up the stream / category at the same time as the details, not after them.
          const parentPromise = resolveArchiveCategory(categoryId, streamId).catch(() => null);
          const gated = await previewGate(gateType, gateId);
          if (!gated.ok || !active) return;

          if (targetId) {
            try {
              const res = await getCareerLibraryDetails(targetId, CAREER_LIBRARY_MODULE_ID, gated.sessionId);
              detailData = res?.data || res;
            } catch (e) {
              console.warn("Direct getCareerLibraryDetails error, fallback to general:", e);
            }
          }

          if (!active) return;

          // Put the page in its real place in the archive (stream + category) so it shows the same
          // sections as when opened step by step (e.g. no institute sections for Career Clusters).
          const resolvedParent = await parentPromise;
          if (!active) return;
          if (resolvedParent) {
            setSelectedStream(resolvedParent.stream);
            setCategories(resolvedParent.categories);
            setSelectedCategory(resolvedParent.item);
          }

          const sourceObj = { ...(searchItem || {}), id: targetId || title, title, name: title };
          const normalizedDetails = normalizeDetailItems(
            Array.isArray(detailData) ? detailData : detailData ? [detailData] : [],
            sourceObj
          );

          setSelectedDetailSource(sourceObj);
          setDetails(normalizedDetails);
          setDetailReturnLevel("streams");
          setCurrentLevel("details");
          return;
        }

        // 2. Second Category
        if (
          normalizedType === "secondcategory" ||
          normalizedType === "second" ||
          searchParams.get("secondCategoryId")
        ) {
          const targetId = isPathLike ? secondCategoryId : (id || searchParams.get("secondCategoryId"));
          const parentPromise = resolveArchiveCategory(categoryId, streamId || searchItem?.streamId).catch(() => null);
          const gated = await previewGate("second", targetId);
          if (!gated.ok || !active) return;
          const nextRes = await getCareerLibraryNext("second", targetId, CAREER_LIBRARY_MODULE_ID, gated.sessionId);
          if (!active) return;

          const data = nextRes ?? {};
          const items = Array.isArray(data?.data) ? data.data : [];

          // Place the page in its real stream / category, like a list tap would.
          const resolvedParent = await parentPromise;
          if (!active) return;
          if (resolvedParent) {
            setSelectedStream(resolvedParent.stream);
            setCategories(resolvedParent.categories);
            setSelectedCategory(resolvedParent.item);
          }

          if (data?.type === "details") {
            const sourceObj = { ...(searchItem || {}), id: targetId, name: title, title };
            setSelectedDetailSource(sourceObj);
            setDetails(normalizeDetailItems(items, sourceObj));
            setDetailReturnLevel("streams");
            setCurrentLevel("details");
          } else {
            setSelectedSecondCategory({ id: targetId, name: title, title });
            setSubCategories(normalizeStepItems(items, "sub"));
            setCurrentLevel("subcategory");
            setDetailReturnLevel("streams");
          }
          return;
        }

        // 3. Category
        if (
          normalizedType === "category" ||
          searchParams.get("categoryId")
        ) {
          const targetId = isPathLike ? categoryId : (id || searchParams.get("categoryId"));
          const parentPromise = resolveArchiveCategory(targetId, streamId || searchItem?.streamId).catch(() => null);
          const gated = await previewGate("category", targetId);
          if (!gated.ok || !active) return;
          const nextRes = await getCareerLibraryNext("category", targetId, CAREER_LIBRARY_MODULE_ID, gated.sessionId);
          if (!active) return;

          const data = nextRes ?? {};
          const items = Array.isArray(data?.data) ? data.data : [];

          // Same item the list tap would have passed (with its stream), not the bare search hit.
          const resolved = await parentPromise;
          if (!active) return;
          if (resolved) {
            setSelectedStream(resolved.stream);
            setCategories(resolved.categories);
          }
          const categoryItem = resolved?.item || normalizeStepItem({ ...(searchItem || {}), id: targetId, title: title || searchItem?.title }, 0, "category");
          setSelectedCategory(categoryItem);

          if (data?.type === "details") {
            const sourceObj = categoryItem;
            setSelectedDetailSource(sourceObj);
            setDetails(normalizeDetailItems(items, sourceObj));
            setDetailReturnLevel(resolved ? "categories" : "streams");
            setCurrentLevel("details");
          } else if (data?.type === "secondcategory") {
            setSelectedCategory(categoryItem);
            setSecondCategories(normalizeStepItems(items, "second"));
            setCurrentLevel("secondcategory");
            setDetailReturnLevel("streams");
          }
          return;
        }

        // 4. Stream
        if (
          normalizedType === "stream" ||
          searchParams.get("streamId") ||
          searchParams.get("stream")
        ) {
          const targetId = id || searchParams.get("streamId");
          const streamObj = { id: targetId, name: title || "Stream", title };
          setSelectedStream(streamObj);

          if (targetId) {
            const catRes = await getCareerLibraryCategoriesByStream(targetId, CAREER_LIBRARY_MODULE_ID);
            if (!active) return;
            const items = Array.isArray(catRes?.data) ? catRes.data : [];
            setCategories(normalizeStepItems(items, "category"));
            setCurrentLevel("categories");
            setDetailReturnLevel("streams");
          }
          return;
        }

        // Fallback: If generic search with ID, try fetching detail first
        if (id) {
          try {
            const gated = await previewGate("details", id);
            if (!gated.ok || !active) return;
            const res = await getCareerLibraryDetails(id, CAREER_LIBRARY_MODULE_ID, gated.sessionId);
            if (active && res?.data) {
              const sourceObj = searchItem || { id, title, name: title };
              setSelectedDetailSource(sourceObj);
              setDetails(normalizeDetailItems(Array.isArray(res.data) ? res.data : [res.data], sourceObj));
              setDetailReturnLevel("streams");
              setCurrentLevel("details");
              return;
            }
          } catch {}
        }
      } catch (err) {
        console.warn("Deep link handling error:", err);
      } finally {
        if (active) {
          setLoading(false);
          setDeepLinkPending(false);
        }
      }
    }

    handleDeepLink();

    return () => {
      active = false;
    };
  }, [pageLocation.search, pageLocation.state, CAREER_LIBRARY_MODULE_ID]);

  const detailUnlocked = hasSubscriptionAccess || moduleStatus !== "locked";

  const pageTitle = useMemo(() => {
    if (currentLevel === "streams") return "Career Archive";
    if (currentLevel === "categories") return selectedStream?.name || "Career Archive";
    if (currentLevel === "secondcategory") return selectedCategory?.name || "Career Archive";
    if (currentLevel === "subcategory") return selectedSecondCategory?.name || "Career Archive";
    if (currentLevel === "details")
      return (
        getItemTitle(
          selectedDetailSource ||
          selectedSubCategory ||
          selectedSecondCategory ||
          selectedCategory
        ) || "Career Archive"
      );
    return "Career Archive";
  }, [
    currentLevel,
    selectedCategory,
    selectedDetailSource,
    selectedSecondCategory,
    selectedStream,
    selectedSubCategory,
  ]);

  function buildReturnTo() {
    return location.pathname;
  }

  function getDetailItemsLabel() {
    return getItemTitle(
      selectedDetailSource ||
      selectedSubCategory ||
      selectedSecondCategory ||
      selectedCategory
    );
  }

  async function handleClick(type, id, item) {
    if (previewExpired) {
      setUnlockModalItem({
        title: "Preview Expired",
        description:
          "Please purchase this module to continue.",
      });

      return;
    }
    setLoading(true);
    setError("");
    setUnlockModalItem(null);
    setSelectedDetailSource(null);

    try {
      // ── STREAM ──────────────────────────────────────────────────────────────
      let currentPreviewSessionId = null;
      if (type === "stream") {
        setSelectedStream(item);
        setSelectedCategory(null);
        setSelectedSecondCategory(null);
        setSelectedSubCategory(null);
        setSecondCategories([]);
        setSubCategories([]);
        setDetails([]);
        setDetailReturnLevel("streams");

        try {
          const response = await getCareerLibraryCategoriesByStream(id, CAREER_LIBRARY_MODULE_ID);
          const items =
            Array.isArray(response?.data) && response.data.length > 0
              ? response.data
              : [];
          setCategories(normalizeStepItems(items, "category"));
          setCurrentLevel("categories");
        } catch (_err) {
          setCategories([]);
          setCurrentLevel("categories");
        }
        return;
      }

      // ── CATEGORY ────────────────────────────────────────────────────────────
      if (type === "category") {
        setSelectedCategory(item);
        let currentPreviewSessionId = null;
        if (moduleStatus === "preview") {
          currentPreviewSessionId = await createPreviewSession("category", id, item);
          if (!currentPreviewSessionId) {
            return;
          }
        }

        const response = await getCareerLibraryNext(
          type,
          id,
          CAREER_LIBRARY_MODULE_ID,
          currentPreviewSessionId
        );
        const data = response ?? {};
        const nextType = data?.type;
        const items = Array.isArray(data?.data) ? data.data : [];

        // A newly opened category starts with no subfield / specialization picked (one could be
        // left from before, e.g. after a breadcrumb jump), so the breadcrumb shows only its path.
        if (nextType === "secondcategory") {
          setSelectedSecondCategory(null);
          setSelectedSubCategory(null);
          setSecondCategories(normalizeStepItems(items, "second"));
          setCurrentLevel("secondcategory");
          setDetailReturnLevel("categories");
          return;
        }

        if (nextType === "details") {
          let previewId = currentPreviewSessionId;
          if (moduleStatus === "preview" && !previewId) {
            previewId = await createPreviewSession("details", id, item);
            if (!previewId) {
              return;
            }
          }

          let detailItems = items;
          if (detailItems.length === 0) {
            try {
              const detailResponse =
                await getCareerLibraryDetails(
                  id,
                  CAREER_LIBRARY_MODULE_ID,
                  previewId
                );
              const detailData = detailResponse ?? {};
              detailItems = Array.isArray(detailData?.data) ? detailData.data : [];
            } catch (_err) { detailItems = []; }
          }
          setSelectedSecondCategory(null);
          setSelectedSubCategory(null);
          setSelectedDetailSource(item);
          setDetails(normalizeDetailItems(detailItems, item));
          setDetailReturnLevel("categories");
          setCurrentLevel("details");
          return;
        }

        setSelectedSecondCategory(null);
        setSelectedSubCategory(null);
        setSecondCategories([]);
        setCurrentLevel("secondcategory");
        return;
      }

      // ── SECOND CATEGORY ─────────────────────────────────────────────────────
      if (type === "second") {
        setSelectedSecondCategory(item);
        let currentPreviewSessionId = null;
        if (moduleStatus === "preview") {
          currentPreviewSessionId = await createPreviewSession("second", id, item);
          if (!currentPreviewSessionId) {
            return;
          }
        }

        const response = await getCareerLibraryNext(
          type,
          id,
          CAREER_LIBRARY_MODULE_ID,
          currentPreviewSessionId
        );
        const data = response ?? {};
        const nextType = data?.type;
        const items = Array.isArray(data?.data) ? data.data : [];

        if (nextType === "subcategory") {
          setSelectedSubCategory(null);
          setSubCategories(normalizeStepItems(items, "sub"));
          setCurrentLevel("subcategory");
          setDetailReturnLevel("secondcategory");
          return;
        }

        if (nextType === "details") {
          let previewId = currentPreviewSessionId;
          if (moduleStatus === "preview" && !previewId) {
            previewId = await createPreviewSession("details", id, item);
            if (!previewId) {
              return;
            }
          }

          let detailItems = items;
          if (detailItems.length === 0) {
            try {
              const detailResponse = await getCareerLibraryDetails(
                id,
                CAREER_LIBRARY_MODULE_ID,
                previewId
              );
              const detailData = detailResponse ?? {};
              detailItems = Array.isArray(detailData?.data) ? detailData.data : [];
            } catch (_err) { detailItems = []; }
          }
          setSelectedSubCategory(null);
          setSelectedDetailSource(item);
          setDetails(normalizeDetailItems(detailItems, item));
          setDetailReturnLevel("secondcategory");
          setCurrentLevel("details");
          return;
        }

        return;
      }

      // ── SUB CATEGORY ────────────────────────────────────────────────────────
      if (type === "sub") {
        setSelectedSubCategory(item);
        let currentPreviewSessionId = null;
        if (moduleStatus === "preview") {
          currentPreviewSessionId = await createPreviewSession("sub", id, item);
          if (!currentPreviewSessionId) {
            return;
          }
        }

        const response = await getCareerLibraryNext(
          type,
          id,
          CAREER_LIBRARY_MODULE_ID,
          currentPreviewSessionId
        );
        const data = response ?? {};
        const nextType = data?.type;
        let items = Array.isArray(data?.data) ? data.data : [];

        if (nextType === "details") {
          let previewId = currentPreviewSessionId;
          if (moduleStatus === "preview" && !previewId) {
            previewId = await createPreviewSession("details", id, item);
            if (!previewId) {
              return;
            }
          }

          const detailResponse =
            await getCareerLibraryDetails(
              id,
              CAREER_LIBRARY_MODULE_ID,
              previewId
            );

          const detailData = detailResponse ?? {};
          const detailItems = Array.isArray(detailData.data)
            ? detailData.data
            : [];

          setSelectedDetailSource(item);
          setDetails(normalizeDetailItems(detailItems, item));
          setDetailReturnLevel("subcategory");
          setCurrentLevel("details");

          return;
        }
        setSelectedDetailSource(item);
        setDetails(normalizeDetailItems(items, item));
        setDetailReturnLevel("subcategory");
        setCurrentLevel("details");

        if (item?.id != null) {
          registerFreeDetailAccess("career-library", String(item.id));
        }
        return;
      }
    } catch (_fetchError) {
      setError("Unable to load the next step. Please try again.");
    } finally {
      setLoading(false);
    }
  }
  async function createPreviewSession(pageType, pageId, item, { force = false } = {}) {
    // `force` is for a deep link that has just checked the live access mode itself.
    if (!force && moduleStatus !== "preview") {
      return null;
    }

    if (!CAREER_LIBRARY_MODULE_ID || !pageType || pageId == null || pageId === "") {
      setError("Unable to start preview because Career Archive details are missing. Please reopen this item from search.");
      return null;
    }

    try {
      const preview = await startPreview({
        moduleId: CAREER_LIBRARY_MODULE_ID,
        pageType,
        pageId,
      });

      // The server answers HTTP 200 with allowed:false when this content isn't free in preview
      // (its category isn't marked free). Show the unlock prompt instead of silently doing nothing.
      if (preview?.allowed === false) {
        setUnlockModalItem(item);
        return null;
      }

      setPreviewSessionId(preview.previewSessionId);
      setPreviewRemaining(preview.remainingSeconds);
      setPreviewExpired(false);

      return preview.previewSessionId;
    } catch (err) {
      if (err?.response?.status === 403) {
        setUnlockModalItem(item);
        return null;
      }

      throw err;
    }
  }

  function handleBack() {
    // From global search on ANOTHER page -> back there. If the search was made from this
    // very page, that target is this page (a no-op), so fall through to the normal level back.
    const returnTo = pageLocation.state?.returnTo;
    const returnPath = String(returnTo || "").split("?")[0];
    if (pageLocation.state?.fromGlobalSearch && returnTo && returnPath !== pageLocation.pathname) {
      navigate(returnTo);
      return;
    }
    if (currentLevel === "streams") {
      goToDashboard();
      return;
    }
    // Do NOT flip the page to "locked" here: that made every card and the next career
    // detail show "Subscription required" after one Back, even for free categories.
    // What is free is decided per page by the server (preview session / accessTier).
    window.history.back();
  }

  // Breadcrumb link: open the page that crumb names (the list under it), the one its card opens.
  function openArchiveCrumb(level, type, item) {
    if (loading || level === currentLevel) return;

    // Usual case: that page is an earlier step in this tab's history. Going back to it shows it
    // as it was without new requests (or a new preview), and Back keeps working from there.
    const trail = window.history.state?.careerArchiveTrail;
    if (archiveHistoryReadyRef.current && Array.isArray(trail) && trail[trail.length - 1] === currentLevel) {
      const index = trail.lastIndexOf(level);
      const rank = ARCHIVE_LEVEL_RANK[level];
      // Only a step every later step went deeper from is this page's parent.
      if (index >= 0 && trail.slice(index + 1).every((step) => ARCHIVE_LEVEL_RANK[step] > rank)) {
        window.history.go(index - (trail.length - 1));
        return;
      }
    }

    // Otherwise (e.g. opened from search) open it the way its card does.
    if (level === "streams") {
      setUnlockModalItem(null);
      setError("");
      setSelectedStream(null);
      setSelectedCategory(null);
      setSelectedSecondCategory(null);
      setSelectedSubCategory(null);
      setSelectedDetailSource(null);
      setDetailReturnLevel("streams");
      setCurrentLevel("streams");
      return;
    }
    if (item?.id == null) return;
    handleClick(type, item.id, item);
  }

  // function handleLockedCareerClick(item, type) {
  //   if (moduleStatus === "locked" && !hasSubscriptionAccess) {
  //     setUnlockModalItem({ item, type });
  //     return;
  //   }
  //   handleClick(type, item?.id, item);
  // }
  function handleLockedCareerClick(item, type) {

    if (
      type === "category" &&
      item?.raw?.accessTier === "locked"
    ) {
      setUnlockModalItem({
        item,
        type,
      });

      return;
    }

    handleClick(type, item?.id, item);
  }
  function handleGoToPlans() {
    const returnTo = buildReturnTo();
    setUnlockModalItem(null);
    navigate(`/app/subscription?returnTo=${encodeURIComponent(returnTo)}`);
  }

  // ── RENDER HELPERS ──────────────────────────────────────────────────────────

  function renderStreamGrid(items) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item, index) => (
          <button
            key={`stream-${item?.id ?? index}`}
            type="button"
            onClick={() => handleClick("stream", item?.id, item)}
            className="group rounded-2xl overflow-hidden border border-gray-200 bg-white text-left transition hover:shadow-lg hover:-translate-y-1"
          >
            <div className="h-40 w-full overflow-hidden bg-gray-100">

              {item?.image ? (
                <img
                  src={item.image}
                  alt={item.name}
                  className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-3xl text-[#9a2119]">
                  <BookOutlined />
                </div>
              )}
            </div>
            <div className="p-4 flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-[#9a2119] line-clamp-2">
                {item?.name}
              </h3>

              <div className="flex items-center justify-between mt-2">
                <span className="text-xs font-semibold text-[#9a2119]">View</span>
                <ArrowRightOutlined className="text-xs opacity-60 group-hover:translate-x-1 transition" />
              </div>
            </div>
          </button>
        ))}
      </div>
    );
  }

  function renderCategoryGrid(items, type = "category") {
    return (
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item, index) => {
          const unlockedItem = moduleStatus !== "locked";
          const isFree =
            type === "category"
              ? item.raw?.accessTier !== "locked"
              : true;
          return (
            <button
              key={`${type}-${item?.id ?? index}`}
              type="button"
              onClick={() => handleLockedCareerClick(item, type)}
              className="group rounded-2xl overflow-hidden border border-gray-200 bg-white text-left transition hover:shadow-lg hover:-translate-y-1"
            >
              <div className="relative h-44 w-full overflow-hidden bg-gray-100">
                <span className={`absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full shadow-sm ${isFree ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                  {isFree ? <UnlockOutlined /> : <LockOutlined />}
                </span>
                {item?.coverImage ? (
                  <img
                    src={item.coverImage}
                    alt={item.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-sm text-gray-400">
                    No Image
                  </div>
                )}
              </div>
              <div className="p-4 flex flex-col gap-2">
                <h3 className="text-sm font-semibold !text-[#9a2119] line-clamp-2">
                  {item.name}
                </h3>
                <p className="text-xs text-gray-500 line-clamp-2">
                  {item.description || "Explore this category"}
                </p>
                <div className="flex items-center justify-between mt-2">
                  <span className="text-xs font-semibold text-[#9a2119]">View</span>
                  <ArrowRightOutlined className="text-xs opacity-60 group-hover:translate-x-1 transition" />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  function renderStepList(items, type) {
    return (
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item, index) => {
          const unlockedItem = moduleStatus !== "locked";

          return (
            <button
              key={`${type}-${item?.id ?? index}`}
              type="button"
              onClick={() => handleLockedCareerClick(item, type)}
              className="flex w-full items-center rounded-[14px] border border-[#f0e4e2] bg-white p-3 text-left transition-all duration-200 hover:border-[#9a2119] hover:shadow-md hover:shadow-[#9a2119]/10"
            >
              <span className="mr-3 flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#fff0e8] text-[#9a2119]">
                <ReadOutlined />
              </span>
              <div className="min-w-0 flex-1">
                <Text className="block text-[15px] font-bold text-ink">
                  {getItemTitle(item)}
                </Text>
                {item?.description ? (
                  <Text className="mt-1 block text-xs leading-5 text-muted">
                    {item.description}
                  </Text>
                ) : null}
              </div>
              {!hasSubscriptionAccess ? (
                <div
                  className={`mr-2 rounded-full px-2 py-1 ${unlockedItem ? "bg-green-100" : "bg-[#f8e8d8]"
                    }`}
                >
                  <Text
                    className="text-[10px] font-black"
                    style={{ color: unlockedItem ? palette.green : palette.primary }}
                  >
                    {unlockedItem ? "FREE" : "LOCK"}
                  </Text>
                </div>
              ) : null}
              <ArrowRightOutlined className="text-[#9a2119] opacity-30 transition-opacity" />
            </button>
          );
        })}
      </div>
    );
  }

  // ── REDESIGNED renderDetailItem ─────────────────────────────────────────────
 // ── REDESIGNED renderDetailItem ─────────────────────────────────────────────
  function renderDetailItem(detail, index) {
    const title = detail?.title || getItemTitle(detail);
    const Section = SectionCard;
    const normalizedStreamName = normalizeStreamKey(selectedStream?.name);
    const hideInstituteSections =
      normalizedStreamName === "careerclusters" ||
      (normalizedStreamName === "competitive" &&
        [
          "governmentjobsafter10th",
          "governmentjobsafter12th",
          "governmentjobsaftergraduation",
          "governmentjobsafterpostgraduation",
        ].includes(normalizeStreamKey(title)));
    const careerpaths = detail?.raw?.careerpaths || [];
    const entranceexams = detail?.raw?.entranceexams || [];
    const jobs = toList(detail?.jobs || detail?.jobScope);
    const salaryRanges = detail?.salaryRanges || [];
    const descriptionSections = getDetailDescriptionSections(detail);
    const hasCareerPath = careerpaths.length > 0 || detail?.path?.length > 0;
    const hasEntranceExams = entranceexams.length > 0 || toList(detail?.exams).length > 0;
    const hasJobs = jobs.length > 0;
    const hasSalary = salaryRanges.length > 0 || Boolean(detail?.salary);
    const sidebarSections = [
      ...descriptionSections.map((item, itemIndex) => ({
        id: `desc-${index}-${item.id ?? itemIndex}`,
        label: item.title || `Description ${itemIndex + 1}`,
        icon: <FileTextOutlined />,
      })),
      ...(hasCareerPath ? [{ id: `path-${index}`, label: "Career Path", icon: <BranchesOutlined /> }] : []),
      ...(hasEntranceExams ? [{ id: `exams-${index}`, label: "Entrance Exams", icon: <SolutionOutlined /> }] : []),
      ...(hasJobs ? [{ id: `jobs-${index}`, label: "Job Scopes", icon: <RocketOutlined /> }] : []),
      ...(hasSalary ? [{ id: `salary-${index}`, label: "Salary Range", icon: <DollarOutlined /> }] : []),
      ...(!hideInstituteSections ? [
        { id: `top-out-${index}`, label: "Institutes outside Odisha", icon: <EnvironmentOutlined /> },
        { id: `top-in-${index}`, label: "Institutes in Odisha", icon: <BankOutlined /> },
      ] : []),
      ];

    function scrollTo(id) {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    // Nothing to show (no description, career path, exams, jobs, salary, media or institutes): say so
    // plainly instead of an empty page with only a "Quick Jump" box.
    if (sidebarSections.length === 0 && !detail?.media) {
      return (
        <div
          key={`detail-${detail?.id ?? index}`}
          className="rounded-[26px] border border-[#f0e4e2] bg-white p-8 text-center shadow-sm"
        >
          <p className="m-0 text-lg font-black text-[#1a0a09]">{title}</p>
          <p className="mb-0 mt-2 text-sm text-[#8c6c67]">
            No details have been added for this yet. Please check back soon.
          </p>
        </div>
      );
    }

    return (
      <div key={`detail-${detail?.id ?? index}`} className="space-y-4">
        {detail?.media ? (
          <MediaBanner media={detail.media} title={title} />
        ) : null}

        <div className="flex gap-6 items-start">
          <div className="hidden lg:block sticky top-4 w-72 shrink-0">
            <div className="overflow-hidden rounded-[28px] border border-[#f0e4e2] bg-white shadow-sm">
              <div className="border-b border-[#f7eeec] px-5 py-4">
                <p className="m-0 text-[11px] font-bold uppercase tracking-[0.24em] text-[#b8837e]">Quick Jump</p>
                <h3 className="mt-1 m-0 text-[18px] font-black text-[#1a0a09]">{title}</h3>
              </div>
              <div className="p-2">
                {sidebarSections.map((sec, i) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => scrollTo(sec.id)}
                    className={`flex w-full items-center gap-3 rounded-[20px] px-4 py-3 text-left transition-colors hover:bg-[#fdf7f5] hover:text-[#9a2119]
                    ${i < sidebarSections.length - 1 ? "mb-1" : ""}`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#fdf0ee] text-[#9a2119]">
                      {sec.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-semibold text-[#1a0a09]">
                        {sec.label}
                      </span>
                    </span>
                    <RightOutlined className="text-[11px] text-[#c7aaa3]" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-5">

              {descriptionSections.length > 0 ? (
                <Section
                  id={`desc-${index}`}
                  icon={<FileTextOutlined />}
                  title="Description"
                  subtitle="What this career is about and why it matters."
                >
                 <div className="space-y-4">
                    {descriptionSections.map((item, itemIndex) => (
                      <div key={item.id ?? itemIndex} id={`desc-${index}-${item.id ?? itemIndex}`} className="scroll-mt-4">
                        <h3 className="m-0 text-[15px] font-black text-[#1a0a09]">{item.title}</h3>
                        {item.descriptionHtml || item.description ? (
                          <div
                            className="prose prose-sm max-w-none mt-2
                                       prose-headings:text-ink
                                       prose-p:text-[#000000]
                                       prose-li:text-[#000000]
                                       prose-a:text-brand
                                       prose-strong:text-ink
                                       prose-table:border prose-table:border-line
                                       prose-td:border prose-td:border-line prose-td:p-2
                                       prose-th:border prose-th:border-line prose-th:p-2
                                       prose-blockquote:border-l-brand"
                            dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.descriptionHtml || item.description || "") }}
                          />
                        ) : null}
                      </div>
                    ))}
                  </div>
                </Section>
              ) : null}

              {hasCareerPath ? (
              <Section
                id={`path-${index}`}
                icon={<BranchesOutlined />}
                title={`Career Path for ${title}`}
                subtitle="A simple path from education to career entry."
              >
                {careerpaths.length > 0 ? (
                  <div className="overflow-x-auto rounded-[20px] border border-[#f0e4e2]">
                    <table className="min-w-[800px] w-full border-collapse text-sm">
                      <thead>
                        <tr className="bg-[#fdf7f6]">
                          {["Path", "Stream", "Graduation", "After Graduation", "After Post Graduation", "Any Other"].map((col) => (
                            <th
                              key={col}
                              className="whitespace-nowrap border-b border-[#f0e4e2] px-4 py-3 text-left font-bold text-[#000000]"
                            >
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {careerpaths.map((cp, cpIdx) => (
                          <tr key={cp?.id ?? cpIdx} className={cpIdx % 2 === 0 ? "bg-white" : "bg-[#fdf9f9]"}>
                            <td className="whitespace-nowrap border-b border-[#f7eeec] px-4 py-3 font-semibold text-[#9a2119]">
                              {`Path ${cpIdx + 1}`}
                            </td>
                            <td className="border-b border-[#f7eeec] px-4 py-3 text-[#62585c]">
                              {cp?.stream || "—"}
                            </td>
                            <td className="border-b border-[#f7eeec] px-4 py-3 text-[#62585c]">{cp?.graduation || "—"}</td>
                            <td className="border-b border-[#f7eeec] px-4 py-3 text-[#62585c]">{cp?.aftergraduation || "—"}</td>
                            <td className="border-b border-[#f7eeec] px-4 py-3 text-[#62585c]">{cp?.afterpostgraduation || "—"}</td>
                            <td className="border-b border-[#f7eeec] px-4 py-3 text-[#62585c]">{cp?.anyother || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : detail?.path?.length > 0 ? (
                  <div className="grid gap-3">
                    {detail.path.map((step, si) => (
                      <div
                        key={si}
                        className="flex items-start gap-3 rounded-[18px] border border-[#f0e4e2] bg-[#fffdfa] px-4 py-3"
                      >
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#9a2119] text-[12px] font-black text-white">
                          {si + 1}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="m-0 text-[14px] font-semibold text-[#000000]">Step {si + 1}</p>
                          <p className="m-0 mt-1 text-[13px] leading-6 text-[#000000]">{step}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="m-0 text-sm text-gray-400">Career path details not available.</p>
                )}
              </Section>
              ) : null}

              {hasEntranceExams ? (
              <Section
                id={`exams-${index}`}
                icon={<SolutionOutlined />}
                title="Entrance Exams"
                subtitle="Relevant exams for this career path."
              >
                {entranceexams.length > 0 ? (
                  <div className="grid gap-3">
                    {entranceexams.map((exam, ei) => (
                      <div
                        key={exam?.id ?? ei}
                        className="rounded-[20px] border border-[#f0e4e2] bg-[#fffdfa] p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#fdf0ee] text-[#9a2119]">
                                <SolutionOutlined />
                              </div>
                              <div className="min-w-0">
                                <p className="m-0 text-[10px] font-bold uppercase tracking-[0.18em] text-[#b8837e]">Exam Name</p>
                                <p className="m-0 text-[16px] font-black text-[#000000]">{exam?.examname || "—"}</p>
                              </div>
                            </div>
                            {/* {exam?.about && exam.about !== "Nothing" ? (
                              <p className="m-0 mt-3 text-[13px] leading-6 text-[#000000] line-clamp-2">{exam.about}</p>
                            ) : null} */}
                          </div>
<div className="flex flex-wrap items-center gap-2">
  <a
  href={exam.url}
target="_blank"
rel="noopener noreferrer"
className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#f0e4e2] text-[#9a2119] transition hover:bg-[#fdf0ee]">
    <ArrowRightOutlined />
                            </a>
                              
</div>
  

                        </div>
                      </div>
                    ))}
                  </div>
                ) : toList(detail?.exams).length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {toList(detail.exams).map((exam, ei) => (
                      <DetailPill key={ei} icon={<SolutionOutlined />} label={exam} />
                    ))}
                  </div>
                ) : (
                  <p className="m-0 text-sm text-gray-400">Entrance exam details not available.</p>
                )}
              </Section>
              ) : null}

             {(detail?.specializationHtml || detail?.importantFactorHtml) && (
                <div className="grid gap-5 sm:grid-cols-2">
                  <Section
                    id={`spec-${index}`}
                    icon={<StarOutlined />}
                    title="Specialization"
                    subtitle="Key specializations in this field."
                  >
                    {detail.specializationHtml ? (
                      <div
                        className="prose prose-sm max-w-none
                                   prose-headings:text-ink
                                   prose-p:text-[#000000]
                                   prose-li:text-[#000000]
                                   prose-a:text-brand
                                   prose-strong:text-ink
                                   prose-table:border prose-table:border-line
                                   prose-td:border prose-td:border-line prose-td:p-2
                                   prose-th:border prose-th:border-line prose-th:p-2
                                   prose-blockquote:border-l-brand"
                        dangerouslySetInnerHTML={{ __html: sanitizeHtml(detail.specializationHtml) }}
                      />
                    ) : (
                      <p className="m-0 text-sm text-gray-400">Not available.</p>
                    )}
                  </Section>

                  <Section
                    id={`imp-${index}`}
                    icon={<CheckCircleOutlined />}
                    title="Important Factors"
                    subtitle="Things to know before choosing this path."
                  >
                    {detail.importantFactorHtml ? (
                      <div
                        className="prose prose-sm max-w-none
                                   prose-headings:text-ink
                                   prose-p:text-[#000000]
                                   prose-li:text-[#000000]
                                   prose-a:text-brand
                                   prose-strong:text-ink
                                   prose-table:border prose-table:border-line
                                   prose-td:border prose-td:border-line prose-td:p-2
                                   prose-th:border prose-th:border-line prose-th:p-2
                                   prose-blockquote:border-l-brand"
                        dangerouslySetInnerHTML={{ __html: sanitizeHtml(detail.importantFactorHtml) }}
                      />
                    ) : (
                      <p className="m-0 text-sm text-gray-400">Not available.</p>
                    )}
                  </Section>
                </div>
              )}

              {hasJobs ? (
              <Section
                id={`jobs-${index}`}
                icon={<RocketOutlined />}
                title="Job Scopes"
                subtitle="Common roles and career directions after this path."
              >
                {jobs.length > 0 ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {jobs.map((scope, ji) => (
                      <div
                        key={ji}
                        className="flex items-start gap-3 rounded-[18px] border border-[#f0e4e2] bg-white px-4 py-3"
                      >
                        <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#fff0e8] text-[#9a2119]">
                          <TrophyOutlined />
                        </span>
                        <p className="m-0 text-[14px] leading-6 text-[#000000]">{scope}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="m-0 text-sm text-gray-400">Job scope not available.</p>
                )}
              </Section>
              ) : null}

              {hasSalary ? (
              <Section
                id={`salary-${index}`}
                icon={<DollarOutlined />}
                title="Salary Range"
                subtitle="Expected salary bands in the field."
              >
                {salaryRanges.length > 0 ? (
                  <ul className="m-0 list-none space-y-3 p-0">
                    {salaryRanges.map((salary, si) => (
                      <li key={salary?.id ?? si} className="flex items-center gap-3">
                        <DollarOutlined className="text-[#9a2119]" />
                        <span className="text-[14px] font-semibold text-[#1a0a09]">{formatSalaryRange(salary)}</span>
                      </li>
                    ))}
                  </ul>
                ) : detail?.salary ? (
                  <div className="rounded-[18px] border border-[#f0e4e2] bg-[#fffdfa] px-4 py-4">
                    <p className="m-0 text-[10px] font-bold uppercase tracking-[0.2em] text-[#b8837e]">Expected Range</p>
                    <p className="m-0 mt-2 text-[16px] font-black text-[#9a2119]">{detail.salary}</p>
                  </div>
                ) : (
                  <p className="m-0 text-sm text-gray-400">Salary details not available.</p>
                )}
              </Section>
              ) : null}
              {!hideInstituteSections ? <Section
                id={`top-out-${index}`}
                icon={<EnvironmentOutlined />}
                title="Institutes outside Odisha"
                subtitle="All matching colleges outside Odisha."
              >
                <InstituteFilterGroup scope={instituteScope} region="outside" emptyText="No colleges found in outside Odisha." />
              </Section> : null}

              {!hideInstituteSections ? <Section
                  id={`top-in-${index}`}
                  icon={<BankOutlined />}
                  title="Institutes in Odisha"
                  subtitle="All matching Odisha colleges."
                >
                  <InstituteFilterGroup scope={instituteScope} region="inside" badge="Odisha" emptyText="No Odisha colleges found." showLocationFilter={false} />
              </Section> : null}

          </div>
        </div>
      </div>
    );
  }

  // ── JSX ─────────────────────────────────────────────────────────────────────

  if (deepLinkPending) {
    return (
      <ModuleScreen className="space-y-5">
        <div className="flex items-center justify-end gap-4">
          <PageHero backOnly onBack={goToDashboard} className="shrink-0 self-start" />
        </div>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Spin size="large" tip="Loading details..."><div className="p-8" /></Spin>
        </div>
      </ModuleScreen>
    );
  }

  return (
    <ModuleScreen className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <LibraryBreadcrumb
            onOpenArchive={() => openArchiveCrumb("streams")}
            crumbs={[
              {
                label: selectedStream?.name,
                onClick: () => openArchiveCrumb("categories", "stream", selectedStream),
              },
              {
                label: selectedCategory?.name,
                onClick: () => openArchiveCrumb("secondcategory", "category", selectedCategory),
              },
              {
                label: selectedSecondCategory?.name,
                onClick: () => openArchiveCrumb("subcategory", "second", selectedSecondCategory),
              },
              ...(currentLevel === "details"
                ? [{ label: selectedSubCategory?.name }, { label: getDetailItemsLabel() }]
                : []),
            ]}
          />
          {currentLevel !== "details" && (
            <>
              <div className="mb-2 flex items-center gap-3">
                <div className="min-w-0">
                  <h1 className="m-0 text-2xl font-black leading-snug text-[#9a2119]">
                    {pageTitle}
                  </h1>
                  <p className="mt-1 mb-0 text-xs text-[#9a2119]">
                    {currentLevel === "streams"
                      ? "Choose a stream to begin exploring career paths."
                      : currentLevel === "categories"
                        ? "Select a category within this stream."
                        : currentLevel === "secondcategory"
                          ? "Choose the next step in this career path."
                          : "Open a specialization to view full details."}
                  </p>
                </div>
              </div>
              <div className="mt-2 h-[3px] w-8 rounded-full bg-[#9a2119]" />
            </>
          )}
        </div>
        <PageHero backOnly onBack={currentLevel === "streams" ? goToDashboard : handleBack} className="shrink-0 self-start" />
        {moduleStatus === "preview" &&
          previewRemaining > 0 &&
          currentLevel === "details" && (
            <div className="mb-4 flex items-center gap-2 rounded-xl bg-green-50 p-3">
              <ClockCircleOutlined className="text-green-700" />
              <div className="m-0 font-semibold text-green-700">
                Preview ends in {previewRemaining} seconds
              </div>
            </div>
          )}

        {previewExpired && currentLevel === "details" && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-red-50 p-3">
            <LockOutlined className="text-red-700" />
            <div className="m-0 font-semibold text-red-700">
              Preview expired. Please purchase a subscription.
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <p className="m-0 text-sm text-muted">
          {currentLevel === "details"
            ? "Loading details..."
            : currentLevel === "categories"
              ? "Loading categories..."
              : "Loading streams..."}
        </p>
      ) : null}
      {error ? (
        <p className="m-0 text-sm font-semibold text-red-500">{error}</p>
      ) : null}

      {currentLevel === "streams" ? (
        <div className="space-y-3">
          {streamItems.length > 0 ? (
            renderStreamGrid(streamItems)
          ) : !loading ? (
            <Empty description="No streams available right now." />
          ) : null}
        </div>
      ) : currentLevel === "categories" ? (
        <div className="space-y-3">
          {categories.length > 0 ? (
            renderCategoryGrid(categories, "category")
          ) : !loading ? (
            <Empty description="No categories available for this stream." />
          ) : null}
        </div>
      ) : currentLevel === "secondcategory" ? (
        <div className="space-y-3">
          {renderCategoryGrid(secondCategories, "second")}
          {!loading && secondCategories.length === 0 ? (
            <Empty description="No next steps available." />
          ) : null}
        </div>
      ) : currentLevel === "subcategory" ? (
        <div className="space-y-3">
          {renderCategoryGrid(subCategories, "sub")}
          {!loading && subCategories.length === 0 ? (
            <Empty description="No specializations available." />
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          {!detailUnlocked ? (
            <PremiumGate
              title="Unlock "
              description="Subscribe to more careers, salary insights, education paths, and institute details."
              returnTo={buildReturnTo()}
            />
          ) : null}
          {details.length > 0 ? (
            details.map((detail, index) => renderDetailItem(detail, index))
          ) : !loading ? (
            <Empty description="No details available for this selection." />
          ) : null}
        </div>
      )}

      <UnlockRedirectModal
        open={Boolean(unlockModalItem)}
        title="Unlock Career Archive"
        itemLabel={unlockModalItem?.item ? getItemTitle(unlockModalItem.item) : ""}
        description="Your free Career Archive access has already been used. Subscribe to unlock"
        onCancel={() => {
          const stayHere = unlockModalItem?.stay; // a blocked link: nothing was opened to go back from
          setUnlockModalItem(null);
          if (!stayHere) handleBack();
        }}
        onConfirm={handleGoToPlans}
      />
    </ModuleScreen>
  );
}
