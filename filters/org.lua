local json = require 'pandoc.json'
local metadata = {}

local function strip_file_scheme(path)
  if path:match('^file:///') then
    return path:gsub('^file://', '')
  end
  return path
end

local function org_to_html(path)
  path = strip_file_scheme(path)
  return path:gsub('%.org$', '.html')
end

local links_file = assert(io.open(os.getenv('DENOTE_LINKS'), 'r'))
local denote_links = json.decode(links_file:read('*a'))['denote-links']
links_file:close()

local link_badges = {
  { pattern = '^https://www%.youtube%.com/', site = 'YouTube' },
  { pattern = '^https://youtu%.be/', site = 'YouTube' },
  { pattern = '^https://github%.com/', site = 'GitHub' },
  { pattern = '^https://bsky%.app/', site = 'Bluesky' },
  { pattern = '^https://mastodon%.social/', site = 'Mastodon' },
  { pattern = '^https://[a-z]+%.wikipedia%.org/', site = 'Wikipedia' },
  { pattern = '%.pdf$', site = 'PDF' },
  { pattern = '^https://arxiv%.org/', site = 'arXiv' },
  { pattern = '^https://www%.linkedin%.com/', site = 'LinkedIn' },
}

function Link(el)
  local identifier = el.target:match('^denote:([%w]+)$')
  if identifier and denote_links[identifier] then
    el.target = denote_links[identifier]
    return el
  end

  el.target = org_to_html(el.target)
  local name = pandoc.utils.stringify(el.content)
  for _, badge in ipairs(link_badges) do
    if el.target:match(badge.pattern) then
      if badge.site == 'PDF' then
        if not name:lower():match('pdf$') then name = name .. ' (PDF)' end
      elseif name:lower() ~= badge.site:lower() then
        name = name .. ' on ' .. badge.site
      end
      el.attributes['aria-label'] = name
      break
    end
  end

  return el
end

function Image(el)
  el.src = strip_file_scheme(el.src)
  return el
end

-- Convert Org's aside div into a semantic HTML aside element.
function Div(el)
  if el.classes:includes('aside') then
    return {
      pandoc.RawBlock('html', '<aside>'),
      table.unpack(el.content),
      pandoc.RawBlock('html', '</aside>')
    }
  end
  return el
end

function RawBlock(raw)
  if raw.format ~= 'org' then
    return nil
  end

  local name, value = raw.text:match('#%+(%w+):%s*(.+)$')
  if name and value then
    metadata[name:lower()] = value
  end
end

function Meta(meta)
  if meta.title then metadata.title = pandoc.utils.stringify(meta.title) end
  if meta.date then metadata.date = pandoc.utils.stringify(meta.date) end
  if meta.author then metadata.author = pandoc.utils.stringify(meta.author) end
  if meta.description then
    metadata.description = pandoc.utils.stringify(meta.description)
  end

  metadata.template = metadata.template or 'page.mako'

  local input = PANDOC_STATE.input_files[1]
  local relative = input:match('content/(.+)$') or pandoc.path.filename(input)
  metadata.path = relative:gsub('%.org$', '.html')
  metadata.link = '/' .. metadata.path
  metadata.slug = pandoc.path.split_extension(pandoc.path.filename(input))

  local output = PANDOC_STATE.output_file:gsub('%.html$', '.json')
  local contents = json.encode(metadata)
  local existing = io.open(output, 'r')
  if existing then
    local previous = existing:read('*a')
    existing:close()
    if previous == contents then return end
  end
  local file = assert(io.open(output, 'w'))
  assert(file:write(contents))
  assert(file:close())
end
