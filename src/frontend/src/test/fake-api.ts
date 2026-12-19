/**
 * The API as the tests see it, for the component tests and the browser tests alike. Every value is invented.
 */
export type FakeSession = { name: string; role: 'Member' | 'Admin' };

export type FakePerson = {
  id: string;
  name: string;
  state: 'NeverEntered' | 'Active' | 'Revoked';
  lastUsedAt: string | null;
};

export type FakePhoto = {
  id: string;
  state: 'Processing' | 'Ready' | 'Failed';
  width: number | null;
  height: number | null;
};

type FakeRequest = {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: string | null;
};

export type FakeStorage = {
  originalsBytes: number;
  renditionsBytes: number;
  freeBytes: number;
  level: 'Enough' | 'Low' | 'Stopped';
};

export type FakeAnswer = { status: number; body?: unknown };

type Failure =
  number | FakeAnswer | 'no connection' | 'not the api' | 'not a person';

export const MEMBER: FakeSession = { name: 'Bà Thử', role: 'Member' };
export const ADMIN: FakeSession = { name: 'quan-tri-thu', role: 'Admin' };
export const GOOD_CODE = 'good-invented-code';
export const GOOD_PASSWORD = 'invented words only';

export class FakeApi {
  session: FakeSession | null = null;
  people: FakePerson[] = [];
  photos: FakePhoto[] = [];
  storage: FakeStorage = {
    originalsBytes: 0,
    renditionsBytes: 0,
    freeBytes: 0,
    level: 'Enough',
  };
  readonly requests: { method: string; path: string; body: unknown }[] = [];

  readonly #failures = new Map<string, Failure>();
  readonly #gates = new Map<string, Promise<void>>();
  #codeCount = 0;
  #photoCount = 0;

  /**
   * Makes a route fail until `repair` is called, for example `fail('GET /api/access/me', 500)`, or with an answer
   * that has a body.
   */
  fail(route: string, failure: Failure) {
    this.#failures.set(route, failure);
  }

  repair() {
    this.#failures.clear();
  }

  /** Keeps a route waiting until the returned function is called. */
  hold(route: string): () => void {
    let release = () => {};
    this.#gates.set(
      route,
      new Promise((resolve) => {
        release = resolve;
      }),
    );

    return () => {
      this.#gates.delete(route);
      release();
    };
  }

  countOf(route: string) {
    return this.requests.filter(
      ({ method, path }) => `${method} ${path}` === route,
    ).length;
  }

  /** The requests that change something. */
  changes() {
    return this.requests.filter(({ method }) => method !== 'GET');
  }

  /** The code that was given last. */
  lastCode() {
    return `new-invented-code-${this.#codeCount}`;
  }

  async answer(request: FakeRequest): Promise<FakeAnswer | 'no connection'> {
    const route = `${request.method} ${request.path}`;
    const contentType = request.headers['content-type'] ?? '';
    const isUpload = route === 'POST /api/photos';
    const body: unknown =
      isUpload || request.body === null || request.body === ''
        ? undefined
        : JSON.parse(request.body);
    this.requests.push({ method: request.method, path: request.path, body });

    const failure = this.#failures.get(route);
    await this.#gates.get(route);

    if (failure === 'no connection') {
      return 'no connection';
    }

    // Such as the sign-in page of a public Wi-Fi network
    if (failure === 'not the api') {
      return { status: 200, body: '<!doctype html><p>Wi-Fi</p>' };
    }

    if (failure === 'not a person') {
      return { status: 200, body: {} };
    }

    // Such as a refusal with its code
    if (typeof failure === 'object') {
      return failure;
    }

    if (failure !== undefined) {
      return { status: failure };
    }

    const isChange = request.method !== 'GET';
    if (isChange && request.headers['x-family-memories'] === undefined) {
      return { status: 403 };
    }

    if (isUpload && !contentType.startsWith('multipart/form-data;')) {
      return { status: 400 };
    }
    if (
      body !== undefined &&
      contentType.startsWith('application/json') === false
    ) {
      return { status: 404 };
    }

    return this.#answerRoute(route, body as Record<string, string> | undefined);
  }

  #answerRoute(
    route: string,
    body: Record<string, string> | undefined,
  ): FakeAnswer {
    if (route === 'GET /api/health/ready') {
      return { status: 200, body: { status: 'healthy' } };
    }

    if (route === 'POST /api/access/enter') {
      if (body?.code !== GOOD_CODE) {
        return { status: 401 };
      }

      this.session = MEMBER;
      return { status: 200, body: this.session };
    }

    if (route === 'POST /api/admin/sign-in') {
      if (body?.username !== ADMIN.name || body.password !== GOOD_PASSWORD) {
        return { status: 401 };
      }

      this.session = ADMIN;
      return { status: 200, body: this.session };
    }

    if (this.session === null) {
      return { status: 401 };
    }

    if (route === 'GET /api/access/me') {
      return { status: 200, body: this.session };
    }

    if (route === 'POST /api/access/sign-out') {
      this.session = null;
      return { status: 204 };
    }

    if (route === 'GET /api/photos/mine') {
      return { status: 200, body: this.photos };
    }
    if (route === 'POST /api/photos') {
      const id = `uploaded-${++this.#photoCount}`;
      const state = 'Processing';
      this.photos = [{ id, state, width: null, height: null }, ...this.photos];
      return { status: 201, body: { id, state } };
    }
    const [, photoMethod, photoId, photoAction] =
      /^(POST|DELETE) \/api\/photos\/([^/]+)(?:\/(retry))?$/.exec(route) ?? [];
    if (photoId !== undefined) {
      const photo = this.photos.find(({ id }) => id === photoId);
      if (!photo) return { status: 404 };
      if (photoMethod === 'DELETE' && !photoAction) {
        this.photos = this.photos.filter(({ id }) => id !== photoId);
        return { status: 204 };
      }
      if (photoMethod === 'POST' && photoAction === 'retry') {
        photo.state = 'Processing';
        return { status: 204 };
      }
    }
    if (route === 'GET /api/admin/storage' && this.session.role === 'Admin') {
      return { status: 200, body: this.storage };
    }

    return this.session.role === 'Admin'
      ? this.#answerPeopleRoute(route, body)
      : { status: 403 };
  }

  #answerPeopleRoute(
    route: string,
    body: Record<string, string> | undefined,
  ): FakeAnswer {
    if (route === 'GET /api/admin/people') {
      return { status: 200, body: this.people };
    }

    if (route === 'POST /api/admin/people') {
      const id = `person-${this.people.length + 1}`;
      this.people = [
        ...this.people,
        {
          id,
          name: body?.name ?? '',
          state: 'NeverEntered',
          lastUsedAt: null,
        },
      ];
      return this.#giveCode(id);
    }

    const [, method, id, action] =
      /^(\w+) \/api\/admin\/people\/([^/]+)(?:\/(\w+))?$/.exec(route) ?? [];
    if (
      id === undefined ||
      this.people.some((person) => person.id === id) === false
    ) {
      return { status: 404 };
    }

    if (method === 'PATCH') {
      this.#change(id, { name: body?.name ?? '' });
      return { status: 204 };
    }

    if (action === 'revoke') {
      this.#change(id, { state: 'Revoked' });
      return { status: 204 };
    }

    this.#change(id, { state: 'NeverEntered' });
    return this.#giveCode(id);
  }

  #change(id: string, changes: Partial<FakePerson>) {
    this.people = this.people.map((person) =>
      person.id === id ? { ...person, ...changes } : person,
    );
  }

  #giveCode(id: string): FakeAnswer {
    this.#codeCount += 1;

    return { status: 200, body: { id, code: this.lastCode() } };
  }
}
