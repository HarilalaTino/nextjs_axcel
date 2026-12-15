import type { CourierSourceDocument } from "./courier-cart-types";

const SOURCE_DATABASE_NAME = "axcel-courier-cart-files";
const SOURCE_STORE_NAME = "source-documents";
const SOURCE_MAX_TOTAL_FILE_SIZE = 25 * 1024 * 1024;

type StoredCourierSourceDocument = CourierSourceDocument & {
  slug: string;
  file: Blob;
};

export class SourceDocumentLimitError extends Error {
  constructor() {
    super("Total source document size limit exceeded");
    this.name = "SourceDocumentLimitError";
  }
}

let sourceDatabasePromise: Promise<IDBDatabase> | null = null;

function getSourceDatabase(): Promise<IDBDatabase> {
  if (typeof window === "undefined" || !window.indexedDB) {
    return Promise.reject(new Error("IndexedDB is unavailable"));
  }
  if (!sourceDatabasePromise) {
    sourceDatabasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = window.indexedDB.open(SOURCE_DATABASE_NAME, 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(SOURCE_STORE_NAME)) {
          const store = database.createObjectStore(SOURCE_STORE_NAME, {
            keyPath: "id",
          });
          store.createIndex("slug", "slug", { unique: false });
        }
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () =>
        reject(
          request.error ?? new Error("Unable to open source document storage"),
        );
    }).catch((error: unknown) => {
      sourceDatabasePromise = null;
      throw error;
    });
  }
  return sourceDatabasePromise;
}

function transactionCompletion(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(
        transaction.error ?? new Error("Source document transaction aborted"),
      );
    transaction.onerror = () =>
      reject(
        transaction.error ?? new Error("Source document transaction failed"),
      );
  });
}

export async function getAllSourceDocuments(): Promise<
  StoredCourierSourceDocument[]
> {
  const database = await getSourceDatabase();
  const transaction = database.transaction(SOURCE_STORE_NAME, "readonly");
  const completed = transactionCompletion(transaction);
  const request = transaction
    .objectStore(SOURCE_STORE_NAME)
    .getAll() as IDBRequest<StoredCourierSourceDocument[]>;
  const documents = await new Promise<StoredCourierSourceDocument[]>(
    (resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error("Unable to load source documents"));
    },
  );
  await completed;
  return documents;
}

export async function getSourceDocument(
  id: string,
): Promise<StoredCourierSourceDocument | undefined> {
  const database = await getSourceDatabase();
  const transaction = database.transaction(SOURCE_STORE_NAME, "readonly");
  const completed = transactionCompletion(transaction);
  const request = transaction
    .objectStore(SOURCE_STORE_NAME)
    .get(id) as IDBRequest<StoredCourierSourceDocument | undefined>;
  const document = await new Promise<
    StoredCourierSourceDocument | undefined
  >((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Unable to load source document"));
  });
  await completed;
  return document;
}

export async function getCourierSourceFiles() {
  const documents = await getAllSourceDocuments();
  return documents.map(({ slug, name, file }) => ({ slug, name, file }));
}

export async function saveSourceDocuments(
  slug: string,
  files: File[],
): Promise<CourierSourceDocument[]> {
  const database = await getSourceDatabase();
  const transaction = database.transaction(SOURCE_STORE_NAME, "readwrite");
  const completed = transactionCompletion(transaction);
  const store = transaction.objectStore(SOURCE_STORE_NAME);
  const existingDocumentsRequest = store.getAll() as IDBRequest<
    StoredCourierSourceDocument[]
  >;
  const documents = files.map((file) => ({
    id: crypto.randomUUID(),
    slug,
    name: file.name,
    size: file.size,
    file,
  }));
  let exceedsTotalLimit = false;
  existingDocumentsRequest.onsuccess = () => {
    const currentTotalSize = existingDocumentsRequest.result.reduce(
      (total, document) => total + document.size,
      0,
    );
    const newTotalSize =
      currentTotalSize +
      documents.reduce((total, document) => total + document.size, 0);
    if (newTotalSize > SOURCE_MAX_TOTAL_FILE_SIZE) {
      exceedsTotalLimit = true;
      transaction.abort();
      return;
    }
    documents.forEach((document) => store.add(document));
  };
  try {
    await completed;
  } catch (error) {
    if (exceedsTotalLimit) throw new SourceDocumentLimitError();
    throw error;
  }
  return documents.map(({ id, name, size }) => ({ id, name, size }));
}

export async function deleteSourceDocument(id: string): Promise<void> {
  const database = await getSourceDatabase();
  const transaction = database.transaction(SOURCE_STORE_NAME, "readwrite");
  const completed = transactionCompletion(transaction);
  transaction.objectStore(SOURCE_STORE_NAME).delete(id);
  await completed;
}

export async function deleteItemSourceDocuments(slug: string): Promise<void> {
  const database = await getSourceDatabase();
  const transaction = database.transaction(SOURCE_STORE_NAME, "readwrite");
  const completed = transactionCompletion(transaction);
  const store = transaction.objectStore(SOURCE_STORE_NAME);
  const request = store.index("slug").getAllKeys(slug);
  const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Unable to find source documents"));
  });
  keys.forEach((key) => store.delete(key));
  await completed;
}

export async function clearSourceDocuments(): Promise<void> {
  const database = await getSourceDatabase();
  const transaction = database.transaction(SOURCE_STORE_NAME, "readwrite");
  const completed = transactionCompletion(transaction);
  transaction.objectStore(SOURCE_STORE_NAME).clear();
  await completed;
}
