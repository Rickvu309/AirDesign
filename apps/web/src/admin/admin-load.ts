import {
  adminRoutes,
  readAdminOverview,
  readAdminPeople,
  readAdminPerson,
  type AdminOverview,
  type AdminPeople,
  type AdminPersonView,
} from "@airdesign/catalog"

export type AdminLoader = {
  readonly overview: (hideTeam: boolean) => Promise<AdminOverview | undefined>
  readonly people: (hideTeam: boolean) => Promise<AdminPeople | undefined>
  readonly person: (hideTeam: boolean, email: string) => Promise<AdminPersonView | undefined>
}

async function post<Data>(
  path: string,
  body: unknown,
  read: (raw: unknown) => Data | undefined,
  send: typeof fetch,
): Promise<Data | undefined> {
  try {
    const response = await send(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
    if (response.status !== 200) return undefined
    return read(await response.json())
  } catch {
    return undefined
  }
}

export function adminLoader(send: typeof fetch = fetch): AdminLoader {
  return {
    overview: (hideTeam) => post(adminRoutes.overview.path, { hideTeam }, readAdminOverview, send),
    people: (hideTeam) => post(adminRoutes.people.path, { hideTeam }, readAdminPeople, send),
    person: (hideTeam, email) => post(adminRoutes.person.path, { hideTeam, email }, readAdminPerson, send),
  }
}
