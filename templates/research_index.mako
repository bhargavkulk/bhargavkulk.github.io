<%inherit file="base.mako"/>
<%!
from date_utils import parse_org_date
%>

<table>
% for entry in research_index:
  <tr>
    <td>
      ${entry['conf']}
    </td>
    <td>
      <a href="${entry['link']}">${entry['title']}</a>
      <br>${entry['authors']}
    </td>
  </tr>
% endfor
</table>
