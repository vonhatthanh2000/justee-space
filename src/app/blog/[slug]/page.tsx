import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { Header } from "@/components/header";
import { BlogToolbar } from "@/components/blog/blog-toolbar";
import { LiveChatWidget } from "@/components/blog/live-chat-widget";
import { TableOfContents } from "@/components/blog/table-of-contents";
import { LanguageFlags } from "@/components/blog/language-flags";
import { ReaderCollection } from "@/components/blog/reader-collection";
import {
  getDocument,
  getDocuments,
  type DocumentCategory,
} from "@/lib/documents";
import {
  documentLanguages,
  formatDocumentDate,
  getBlogHref,
  getDocumentHref,
  isDocumentLanguage,
  slugifyHeading,
} from "@/lib/document-language";
import { prepareDocumentMarkdown } from "@/lib/document-markdown";
import styles from "../blog.module.css";

type DocumentPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
};

export function generateStaticParams() {
  return getDocuments().map((document) => ({ slug: document.slug }));
}

export async function generateMetadata({
  params,
  searchParams,
}: DocumentPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { lang } = await searchParams;
  const requestedLanguage = Array.isArray(lang) ? lang[0] : lang;
  const document = getDocument(
    slug,
    isDocumentLanguage(requestedLanguage) ? requestedLanguage : undefined,
  );
  return document
    ? {
        title: `${document.title} | Thanh`,
        description: document.summary,
        alternates: {
          languages: Object.fromEntries(
            document.languages.map((language) => [
              language,
              getDocumentHref(slug, language),
            ]),
          ),
        },
      }
    : { title: "Document not found | Thanh" };
}

export default async function DocumentPage({
  params,
  searchParams,
}: DocumentPageProps) {
  const { slug } = await params;
  const { lang } = await searchParams;
  const requestedLanguage = Array.isArray(lang) ? lang[0] : lang;
  const language = isDocumentLanguage(requestedLanguage)
    ? requestedLanguage
    : undefined;
  const document = getDocument(slug, language);

  if (!document) notFound();

  const documentLanguage = document.language;
  const documents = getDocuments(document.language);
  const documentsByPart = Array.from(
    documents
      .reduce((groups, item) => {
        const part =
          item.part ??
          (document.language === "vi"
            ? "Các bài viết khác"
            : "Other documents");
        const groupKey = `${item.category}:${part}`;
        const group = groups.get(groupKey) ?? {
          category: item.category,
          label: part,
          documents: [] as typeof documents,
        };
        group.documents.push(item);
        groups.set(groupKey, group);
        return groups;
      }, new Map<string, { category: DocumentCategory; label: string; documents: typeof documents }>())
      .values(),
  )
    .map((group) => ({
      ...group,
      documents: [...group.documents].sort((first, second) =>
        first.title.localeCompare(second.title, document.language, {
          numeric: true,
        }),
      ),
    }))
    .sort(
      (first, second) =>
        (first.category === "Personal" ? 0 : 1) -
          (second.category === "Personal" ? 0 : 1) ||
        first.label.localeCompare(second.label, document.language, {
          numeric: true,
        }),
    );
  const relatedSlugs = Array.from(
    new Set([...document.connections, ...document.backlinks]),
  );
  const related = relatedSlugs
    .map((relatedSlug) => documents.find((item) => item.slug === relatedSlug))
    .filter((item) => item !== undefined);
  const headings = Array.from(
    document.content.matchAll(/^##\s+(.+)$/gm),
    (match) => ({
      label: match[1],
      id: slugifyHeading(match[1]),
    }),
  );
  const copy =
    document.language === "vi"
      ? {
          allDocuments: "Tất cả bài viết",
          collection: "Trong tuyển tập này",
          navigation: "Các bài viết",
          minutes: "phút đọc",
          connections: "liên kết",
          continue: "Đọc tiếp các bài viết liên quan",
          connected: "Bài viết liên quan",
          onThisPage: "Trong bài viết",
        }
      : {
          allDocuments: "All documents",
          collection: "In this collection",
          navigation: "Blog documents",
          minutes: "min read",
          connections: "connections",
          continue: "Continue through the graph",
          connected: "Connected documents",
          onThisPage: "On this page",
        };

  function localizeInternalHref(href: string): string {
    const [path, hash] = href.split("#");
    const targetSlug = path.replace("/blog/", "").split("?")[0];
    const targetDocument = documents.find((item) => item.slug === targetSlug);
    const targetLanguage = targetDocument?.language ?? documentLanguage;
    const localizedPath = getDocumentHref(targetSlug, targetLanguage);
    return hash ? `${localizedPath}#${hash}` : localizedPath;
  }

  return (
    <main className={styles.blogRoot}>
      <Header />
      <BlogToolbar activeMode="documents" language={document.language} />
      <div className={styles.readerLayout}>
        <aside className={styles.readerCollection}>
          <Link
            className={styles.backToCollection}
            href={getBlogHref(document.language)}
          >
            <ArrowLeft size={15} /> {copy.allDocuments}
          </Link>
          <p className={styles.railLabel}>{copy.collection}</p>
          <ReaderCollection
            activeSlug={document.slug}
            groups={documentsByPart.map((group) => ({
              label: group.label,
              defaultOpen: group.category === "Personal",
              items: group.documents.map((item) => ({
                slug: item.slug,
                title: item.title,
                categoryClassName: styles[item.category.toLowerCase()],
                href: getDocumentHref(item.slug, item.language),
              })),
            }))}
            key={document.slug}
            label={copy.navigation}
          />
        </aside>

        <article className={styles.readerArticle} lang={document.language}>
          <header className={styles.documentHeader}>
            <div className={styles.documentTopline}>
              <span
                className={`${styles.categoryName} ${styles[document.category.toLowerCase()]}`}
              >
                {document.category}
              </span>
              <LanguageFlags languages={document.languages} />
            </div>
            {document.part ? (
              <span className={styles.documentPart}>{document.part}</span>
            ) : null}
            <h1
              className={
                document.language === "vi"
                  ? styles.vietnameseHeading
                  : undefined
              }
            >
              {document.title}
            </h1>
            <p>{document.summary}</p>
            <div className={styles.documentTags} aria-label="Tags">
              {document.tags.map((tag) => (
                <span key={tag}>#{tag}</span>
              ))}
            </div>
            <div className={styles.documentMeta}>
              <time dateTime={document.publishedAt}>
                {formatDocumentDate(document.publishedAt, document.language)}
              </time>
              <span>
                {document.readingMinutes} {copy.minutes}
              </span>
              <span>
                {related.length} {copy.connections}
              </span>
            </div>
            <nav
              className={styles.languageSwitch}
              aria-label="Language versions"
            >
              {document.languages.map((availableLanguage) => (
                <Link
                  className={
                    availableLanguage === document.language
                      ? styles.languageActive
                      : ""
                  }
                  href={getDocumentHref(document.slug, availableLanguage)}
                  hrefLang={availableLanguage}
                  key={availableLanguage}
                >
                  <span aria-hidden="true">
                    {documentLanguages[availableLanguage].flag}
                  </span>
                  {documentLanguages[availableLanguage].label}
                </Link>
              ))}
            </nav>
          </header>

          <div className={styles.markdownBody}>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                h1: () => null,
                h2: ({ children }) => {
                  const id = slugifyHeading(String(children));
                  return (
                    <h2
                      className={
                        document.language === "vi"
                          ? styles.vietnameseHeading
                          : undefined
                      }
                      id={id}
                    >
                      {children}
                    </h2>
                  );
                },
                a: ({ href = "", children }) =>
                  href.startsWith("/blog/") ? (
                    <Link href={localizeInternalHref(href)}>{children}</Link>
                  ) : (
                    <a href={href} rel="noreferrer" target="_blank">
                      {children}
                    </a>
                  ),
                img: ({ src, alt, title }) =>
                  alt === "float-left" ? (
                    <img
                      className={styles.floatLeftImage}
                      src={src}
                      title={title}
                      alt=""
                    />
                  ) : (
                    <img src={src} alt={alt} title={title} />
                  ),
              }}
            >
              {prepareDocumentMarkdown(document.content)}
            </ReactMarkdown>
          </div>

          {related.length ? (
            <footer className={styles.documentFooter}>
              <h2
                className={
                  document.language === "vi"
                    ? styles.vietnameseHeading
                    : undefined
                }
              >
                {copy.continue}
              </h2>
              <div>
                {related.map((item) => (
                  <Link
                    href={getDocumentHref(item.slug, item.language)}
                    key={item.slug}
                  >
                    <span>{item.category}</span>
                    <strong
                      className={
                        item.language === "vi"
                          ? styles.vietnameseHeading
                          : undefined
                      }
                    >
                      {item.title}
                    </strong>
                    <ArrowRight size={16} />
                  </Link>
                ))}
              </div>
            </footer>
          ) : null}
        </article>

        <aside className={styles.contextRail}>
          {headings.length ? (
            <TableOfContents items={headings} label={copy.onThisPage} />
          ) : null}

          <div className={styles.connectionList}>
            <p className={styles.railLabel}>{copy.connected}</p>
            {related.map((item) => (
              <Link
                href={getDocumentHref(item.slug, item.language)}
                key={item.slug}
              >
                <span className={styles[item.category.toLowerCase()]} />
                {item.title}
              </Link>
            ))}
          </div>
        </aside>
      </div>
      <LiveChatWidget />
    </main>
  );
}
