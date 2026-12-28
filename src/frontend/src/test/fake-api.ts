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
  /** The post the photo is in, for "Ảnh của tôi". */
  postId?: string | null;
};

export type FakePost = {
  id: string;
  author: string;
  isAuthorRevoked: boolean | null;
  createdAt: string;
  date: string;
  caption: string | null;
  isEdited: boolean;
  photos: FakePhoto[];
  commentCount: number;
  reactions: Record<string, number>;
  myReaction: string | null;
  canEdit: boolean;
  canDelete: boolean;
};

export type FakeComment = {
  id: string;
  author: string;
  createdAt: string;
  text: string;
  canDelete: boolean;
};

/** Who chose what for a post. */
export type FakeReaction = { name: string; kind: string };

type FakeRequest = {
  method: string;
  path: string;
  /** The query string, such as `?after=x`, or empty. */
  query?: string;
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
  | number
  | FakeAnswer
  | 'no connection'
  | 'not the api'
  | 'not a person'
  // The request is handled, but its answer never arrives
  | 'lost answer';

export const MEMBER: FakeSession = { name: 'Bà Thử', role: 'Member' };
export const ADMIN: FakeSession = { name: 'quan-tri-thu', role: 'Admin' };
export const GOOD_CODE = 'good-invented-code';
export const GOOD_PASSWORD = 'invented words only';
export const POSTS_PER_PAGE = 10;
export const TIMELINE_PER_PAGE = 20;
/** In the order in which the API lists them. */
const REACTION_KINDS = ['heart', 'like', 'laugh', 'wow', 'sad'];

/** The day in Vietnam (UTC+7) of a moment, as the API writes a post's date. */
export function vietnamDay(time: Date): string {
  return new Date(time.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** An invented post by another member, posted now, with one ready photo. */
export function fakePost(changes: Partial<FakePost> = {}): FakePost {
  const id = changes.id ?? 'post-1';
  const createdAt = changes.createdAt ?? new Date().toISOString();
  return {
    id,
    author: 'Cô Thử',
    isAuthorRevoked: null,
    createdAt,
    date: vietnamDay(new Date(createdAt)),
    caption: null,
    isEdited: false,
    photos: [{ id: `${id}-photo-1`, state: 'Ready', width: 800, height: 600 }],
    commentCount: 0,
    reactions: {},
    myReaction: null,
    canEdit: false,
    canDelete: false,
    ...changes,
  };
}

/** An invented comment by another member, written now. */
export function fakeComment(changes: Partial<FakeComment> = {}): FakeComment {
  return {
    id: 'comment-1',
    author: 'Cô Thử',
    createdAt: new Date().toISOString(),
    text: 'Ảnh đẹp quá',
    canDelete: false,
    ...changes,
  };
}

export class FakeApi {
  session: FakeSession | null = null;
  people: FakePerson[] = [];
  photos: FakePhoto[] = [];
  /** Newest first, as the API orders Home. */
  posts: FakePost[] = [];
  /** The comments of a post by its ID, oldest first. A post in here has as many comments as the list. */
  comments: Record<string, FakeComment[]> = {};
  /** Who reacted to a post by its ID, oldest first. The numbers of a post in here come from the list. */
  reactions: Record<string, FakeReaction[]> = {};
  storage: FakeStorage = {
    originalsBytes: 0,
    renditionsBytes: 0,
    freeBytes: 0,
    level: 'Enough',
  };
  readonly requests: {
    method: string;
    path: string;
    /** Left out when empty, so that tests of other routes can compare requests without it. */
    query?: string;
    body: unknown;
  }[] = [];

  readonly #failures = new Map<string, Failure>();
  readonly #gates = new Map<string, Promise<void>>();
  #codeCount = 0;
  #photoCount = 0;
  #postCount = 0;
  #commentCount = 0;
  /** The content of each post by its request ID, as the API remembers it (DEC-705). */
  readonly #postRequests = new Map<
    string,
    { content: string; postId: string }
  >();
  /** The same for comments. */
  readonly #commentRequests = new Map<
    string,
    { content: string; comment: FakeComment }
  >();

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
    const query = request.query ?? '';
    this.requests.push({
      method: request.method,
      path: request.path,
      query: query === '' ? undefined : query,
      body,
    });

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

    if (typeof failure === 'number') {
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

    if (route === 'POST /api/posts') {
      const answer = this.#makePost(body);
      return failure === 'lost answer' ? 'no connection' : answer;
    }

    const answer = this.#answerRoute(
      route,
      body as Record<string, string> | undefined,
      new URLSearchParams(query),
    );
    return failure === 'lost answer' ? 'no connection' : answer;
  }

  /** `POST /api/posts`, with the steps and refusals of plan §5. */
  #makePost(body: unknown): FakeAnswer {
    if (this.session === null) {
      return { status: 401 };
    }

    const { requestId, photoIds, caption, date } = (body ?? {}) as {
      requestId?: string;
      photoIds?: string[];
      caption?: string;
      date?: string;
    };
    if (typeof requestId !== 'string') {
      return { status: 400 };
    }

    const ids = photoIds ?? [];
    const content = JSON.stringify([ids, caption ?? null, date ?? null]);
    const earlier = this.#postRequests.get(requestId);
    if (earlier !== undefined) {
      const post = this.posts.find(({ id }) => id === earlier.postId);
      return earlier.content === content && post !== undefined
        ? { status: 201, body: this.#show(post) }
        : refusal(409, 'request_reused');
    }

    if (ids.length === 0 || ids.length > 20 || new Set(ids).size < ids.length) {
      return refusal(400, 'post_photos_invalid');
    }
    if ((caption ?? '').length > 2000) {
      return refusal(400, 'caption_too_long');
    }

    const photos = ids.map((id) =>
      this.photos.find((photo) => photo.id === id),
    );
    if (
      photos.some(
        (photo) =>
          photo === undefined ||
          photo.state === 'Failed' ||
          (photo.postId ?? null) !== null,
      )
    ) {
      return refusal(409, 'photos_unavailable');
    }

    const id = `new-post-${++this.#postCount}`;
    const createdAt = new Date();
    const post: FakePost = {
      ...fakePost({ id, createdAt: createdAt.toISOString() }),
      author: this.session.name,
      date: date ?? vietnamDay(createdAt),
      caption: caption === undefined || caption === '' ? null : caption,
      photos: photos.map((photo) => ({
        id: photo!.id,
        state: photo!.state,
        width: photo!.width,
        height: photo!.height,
      })),
      canEdit: true,
      canDelete: true,
    };
    for (const photo of photos) {
      photo!.postId = id;
    }
    this.posts = [post, ...this.posts];
    this.#postRequests.set(requestId, { content, postId: id });
    return { status: 201, body: this.#show(post) };
  }

  #answerRoute(
    route: string,
    body: Record<string, string> | undefined,
    query: URLSearchParams,
  ): FakeAnswer {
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

    if (route.startsWith('GET /api/timeline')) {
      return this.#answerTimelineRoute(route, query);
    }

    const [, commentedMethod, commentedId] =
      /^(GET|POST) \/api\/posts\/([^/]+)\/comments$/.exec(route) ?? [];
    if (commentedId !== undefined) {
      return this.#answerCommentsRoute(
        commentedMethod!,
        commentedId,
        this.session,
        body,
      );
    }
    const [, reactionMethod, reactedId, reactionPath] =
      /^(GET|PUT|DELETE) \/api\/posts\/([^/]+)\/(reactions?)$/.exec(route) ??
      [];
    if (reactedId !== undefined) {
      const isList = reactionPath === 'reactions';
      return isList === (reactionMethod === 'GET')
        ? this.#answerReactionRoute(
            reactionMethod!,
            reactedId,
            this.session,
            body?.kind,
          )
        : { status: 404 };
    }
    const [, deletedCommentId] =
      /^DELETE \/api\/comments\/([^/]+)$/.exec(route) ?? [];
    if (deletedCommentId !== undefined) {
      return this.#deleteComment(deletedCommentId);
    }

    if (route.startsWith('GET /api/posts')) {
      return this.#answerPostRoute(route, query);
    }

    const [, postMethod, changedId] =
      /^(PATCH|DELETE) \/api\/posts\/([^/]+)$/.exec(route) ?? [];
    if (changedId !== undefined) {
      return postMethod === 'PATCH'
        ? this.#changePost(changedId, body)
        : this.#deletePost(changedId, query);
    }

    if (route === 'GET /api/photos/mine') {
      return {
        status: 200,
        body: this.photos.map((photo) => {
          const postId = photo.postId ?? null;
          return {
            ...photo,
            postId,
            postPhotoCount: this.photos.filter(
              (other) => postId !== null && other.postId === postId,
            ).length,
          };
        }),
      };
    }
    if (route === 'POST /api/photos') {
      const id = `uploaded-${++this.#photoCount}`;
      const state = 'Processing';
      this.photos = [{ id, state, width: null, height: null }, ...this.photos];
      return { status: 201, body: { id, state } };
    }
    const [, deletedId] = /^DELETE \/api\/photos\/([^/]+)$/.exec(route) ?? [];
    if (deletedId !== undefined) {
      return this.#deletePhoto(deletedId, query);
    }
    const [, photoMethod, photoId, photoAction] =
      /^(POST) \/api\/photos\/([^/]+)\/(retry)$/.exec(route) ?? [];
    if (photoId !== undefined) {
      const photo = this.photos.find(({ id }) => id === photoId);
      if (!photo) return { status: 404 };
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

  #answerPostRoute(route: string, query: URLSearchParams): FakeAnswer {
    if (route === 'GET /api/posts') {
      // The real cursor holds a time and an ID; the ID of the last post shown is enough here
      const after = query.get('after');
      const start =
        after === null ? 0 : this.posts.findIndex(({ id }) => id === after) + 1;
      if (after !== null && start === 0) {
        return { status: 400 };
      }

      const posts = this.posts.slice(start, start + POSTS_PER_PAGE);
      const hasMore = start + POSTS_PER_PAGE < this.posts.length;
      return {
        status: 200,
        body: {
          posts: posts.map((post) => this.#show(post)),
          next: hasMore ? (posts.at(-1)?.id ?? null) : null,
        },
      };
    }

    const [, postId] = /^GET \/api\/posts\/([^/]+)$/.exec(route) ?? [];
    const post = this.posts.find(({ id }) => id === postId);
    return post === undefined
      ? { status: 404, body: { status: 404, code: 'post_not_found' } }
      : { status: 200, body: this.#show(post) };
  }

  /** A post as the API answers with it: with its comments and reactions counted. */
  #show(post: FakePost): FakePost {
    const reactions = this.reactions[post.id];
    const counts: Record<string, number> = {};
    for (const { kind } of reactions ?? []) {
      counts[kind] = (counts[kind] ?? 0) + 1;
    }

    return {
      ...post,
      reactions: reactions === undefined ? post.reactions : counts,
      myReaction:
        reactions === undefined
          ? post.myReaction
          : (reactions.find(({ name }) => name === this.session?.name)?.kind ??
            null),
      commentCount: this.comments[post.id]?.length ?? post.commentCount,
    };
  }

  /** `GET` and `POST /api/posts/{id}/comments`, with the refusals of plan §5. */
  #answerCommentsRoute(
    method: string,
    postId: string,
    session: FakeSession,
    body: Record<string, string> | undefined,
  ): FakeAnswer {
    if (this.posts.some(({ id }) => id === postId) === false) {
      return refusal(404, 'post_not_found');
    }

    const comments = this.comments[postId] ?? [];
    if (method === 'GET') {
      return { status: 200, body: { comments } };
    }

    const requestId = body?.requestId;
    if (requestId === undefined) {
      return { status: 400 };
    }

    const text = (body?.text ?? '').trim();
    if (text === '') {
      return refusal(400, 'comment_empty');
    }
    if (text.length > 1000) {
      return refusal(400, 'comment_too_long');
    }

    const content = JSON.stringify([postId, text]);
    const earlier = this.#commentRequests.get(requestId);
    if (earlier !== undefined) {
      return earlier.content === content
        ? { status: 201, body: earlier.comment }
        : refusal(409, 'request_reused');
    }

    const comment = fakeComment({
      id: `new-comment-${++this.#commentCount}`,
      author: session.name,
      text,
      canDelete: true,
    });
    this.comments = { ...this.comments, [postId]: [...comments, comment] };
    this.#commentRequests.set(requestId, { content, comment });
    return { status: 201, body: comment };
  }

  /** `GET /api/posts/{id}/reactions`, and `PUT` and `DELETE /api/posts/{id}/reaction` (plan §5). */
  #answerReactionRoute(
    method: string,
    postId: string,
    { name }: FakeSession,
    kind: string | undefined,
  ): FakeAnswer {
    const post = this.posts.find(({ id }) => id === postId);
    if (post === undefined) {
      return refusal(404, 'post_not_found');
    }

    const reactions = this.reactions[postId] ?? [];
    if (method === 'GET') {
      const ordered = REACTION_KINDS.flatMap((each) =>
        reactions.filter((reaction) => reaction.kind === each),
      );
      return { status: 200, body: { reactions: ordered } };
    }

    const others = reactions.filter((reaction) => reaction.name !== name);
    if (method === 'DELETE') {
      this.reactions = { ...this.reactions, [postId]: others };
      return { status: 200, body: this.#show(post) };
    }

    if (kind === undefined || REACTION_KINDS.includes(kind) === false) {
      return refusal(400, 'reaction_unknown');
    }

    this.reactions = {
      ...this.reactions,
      [postId]: [...others, { name, kind }],
    };
    return { status: 200, body: this.#show(post) };
  }

  /** `DELETE /api/comments/{id}`: for its writer and the Admin only (plan §5). */
  #deleteComment(commentId: string): FakeAnswer {
    const [postId, comments] =
      Object.entries(this.comments).find(([, each]) =>
        each.some(({ id }) => id === commentId),
      ) ?? [];
    if (postId === undefined || comments === undefined) {
      return refusal(404, 'comment_not_found');
    }
    if (comments.find(({ id }) => id === commentId)?.canDelete !== true) {
      return { status: 403 };
    }

    this.comments = {
      ...this.comments,
      [postId]: comments.filter(({ id }) => id !== commentId),
    };
    return { status: 204 };
  }

  /**
   * `GET /api/timeline` and `GET /api/timeline/months`, as the API answers them (plan §5): posts with photos by their
   * date and then their ID, newest first, 20 at a time, from the last day of `month` and after the cursor `after`.
   */
  #answerTimelineRoute(route: string, query: URLSearchParams): FakeAnswer {
    const posts = this.posts
      .filter(({ photos }) => photos.length > 0)
      .sort((a, b) =>
        a.date === b.date
          ? compareText(b.id, a.id)
          : compareText(b.date, a.date),
      );

    if (route === 'GET /api/timeline/months') {
      const months = new Set(posts.map(({ date }) => date.slice(0, 7)));
      return { status: 200, body: { months: [...months] } };
    }
    if (route !== 'GET /api/timeline') {
      return { status: 404 };
    }

    const month = query.get('month');
    if (
      month !== null &&
      /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month) === false
    ) {
      return { status: 400 };
    }

    // The real cursor is `2025-02-10_` and the ID of the post
    const after = query.get('after');
    const cursor =
      after === null ? null : /^(\d{4}-\d{2}-\d{2})_(.+)$/.exec(after);
    if (after !== null && cursor === null) {
      return { status: 400 };
    }

    const lastDay = month === null ? null : `${month}-${lastDayOf(month)}`;
    const rest = posts.filter(
      ({ date, id }) =>
        (lastDay === null || date <= lastDay) &&
        (cursor === null ||
          date < cursor[1]! ||
          (date === cursor[1] && id < cursor[2]!)),
    );
    const page = rest.slice(0, TIMELINE_PER_PAGE);
    const last = page.at(-1);
    return {
      status: 200,
      body: {
        posts: page.map((post) => this.#show(post)),
        next:
          rest.length > TIMELINE_PER_PAGE && last !== undefined
            ? `${last.date}_${last.id}`
            : null,
      },
    };
  }

  /** `PATCH /api/posts/{id}`: the new date and caption replace what the post has (plan §5). */
  #changePost(
    postId: string,
    body: Record<string, string> | undefined,
  ): FakeAnswer {
    const post = this.posts.find(({ id }) => id === postId);
    if (post === undefined) {
      return refusal(404, 'post_not_found');
    }
    if (post.canEdit === false) {
      return { status: 403 };
    }

    const date = body?.date;
    const caption = body?.caption || null;
    if (date === undefined) {
      return { status: 400 };
    }
    if ((caption ?? '').length > 2000) {
      return refusal(400, 'caption_too_long');
    }
    if (date > vietnamDay(new Date())) {
      return refusal(400, 'date_in_future');
    }

    const isEdited =
      post.isEdited || post.date !== date || post.caption !== caption;
    const changed = { ...post, date, caption, isEdited };
    this.posts = this.posts.map((each) =>
      each.id === postId ? changed : each,
    );
    return { status: 200, body: this.#show(changed) };
  }

  /** `DELETE /api/posts/{id}`: the photos are kept, or deleted too for a revoked person (plan §5). */
  #deletePost(postId: string, query: URLSearchParams): FakeAnswer {
    const post = this.posts.find(({ id }) => id === postId);
    if (post === undefined) {
      return refusal(404, 'post_not_found');
    }
    if (post.canDelete === false) {
      return { status: 403 };
    }

    const withPhotos = query.get('photos') === 'delete';
    if (withPhotos && post.isAuthorRevoked !== true) {
      return refusal(409, 'author_has_access');
    }

    const ids = new Set(post.photos.map(({ id }) => id));
    this.posts = this.posts.filter(({ id }) => id !== postId);
    this.photos = withPhotos
      ? this.photos.filter(({ id }) => ids.has(id) === false)
      : this.photos.map((photo) =>
          ids.has(photo.id) ? { ...photo, postId: null } : photo,
        );
    return { status: 204 };
  }

  /** `DELETE /api/photos/{id}`: refused when the warning the page showed is out of date (plan §5). */
  #deletePhoto(photoId: string, query: URLSearchParams): FakeAnswer {
    const own = this.photos.find(({ id }) => id === photoId);
    const post = this.posts.find(({ photos }) =>
      photos.some(({ id }) => id === photoId),
    );
    if (own === undefined && post === undefined) {
      return { status: 404 };
    }

    const postId = post?.id ?? own?.postId ?? null;
    const count =
      post?.photos.length ??
      this.photos.filter((photo) => photo.postId === postId).length;
    const posted = count === 1 ? 'last' : 'posted';
    const truth = postId === null ? 'unposted' : posted;
    if ((query.get('expected') ?? 'unposted') !== truth) {
      return refusal(409, 'photo_changed');
    }

    this.photos = this.photos.filter(({ id }) => id !== photoId);
    this.posts = this.posts
      .map((each) => ({
        ...each,
        photos: each.photos.filter(({ id }) => id !== photoId),
      }))
      .filter((each) => each.photos.length > 0);
    return { status: 204 };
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

/** Plain code-unit order, as PostgreSQL orders the dates and the IDs. */
function compareText(a: string, b: string) {
  if (a === b) {
    return 0;
  }

  return a < b ? -1 : 1;
}

/** The number of the last day of a month `yyyy-MM`, with two digits. */
function lastDayOf(month: string) {
  const [year, number] = month.split('-').map(Number);
  return String(new Date(Date.UTC(year!, number!, 0)).getUTCDate()).padStart(
    2,
    '0',
  );
}

function refusal(status: number, code: string): FakeAnswer {
  return { status, body: { status, code } };
}
