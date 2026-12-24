export function readAskedFlags(flags, refuse) {
  if (flags.format !== undefined && flags.views === undefined) refuse("--format needs --views")
  if (flags.format !== undefined && flags.style !== undefined)
    refuse("--format draws each page in its own look; leave out --style")
  const named = ["views", "agents", "same"].filter((check) => flags[check])
  if (flags.set === undefined && named.length > 0) flags.named = named
}
