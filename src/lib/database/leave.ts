export async function loadLeavePages<T>(
  load: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
  label: string,
) {
  const all: T[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await load(from, from + 499);
    if (error || !data)
      throw new Error(`Unable to load ${label}.`, { cause: error });
    all.push(...data);
    if (data.length < 500) return all;
  }
}
