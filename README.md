# <img src="docs/about/mark.svg" width="36" height="36" alt="" align="center"> Mirqab | مرقاب

<!-- film -->
![Ten seconds of Mirqab: an attack on the safety system reaches the gas, then one defense is added and the same attack stops](docs/about/flow-en.gif)

Choose the defenses of a gas plant and see whether the attacker gets through.

**[Open it](https://mirqab.3li.info/)** | [How it works](https://mirqab.3li.info/about/en/) | [بالعربية](#بالعربية)
<!-- /film -->

A cyber range for a fictional liquefied natural gas plant in Qatar. You spend a limited budget on defenses, launch an attack and follow it from the first stolen password to the process itself. If it gets that far, the safety system stops the plant and burns the gas at the flare, unless the attacker has disabled it first. It runs in the browser in Arabic and English, and comes with an MCP server.

## The plant

Gas arrives from the field, is cleaned and dried, turned into liquid at 161 degrees below zero, stored and loaded onto carriers. The range shows one reading for each of the six units on a scale with its safe band, its warning level and its trip point.

The safety system watches two of them, the refrigerant pressure in liquefaction and the pressure of the storage tank. When either reaches its trip point it closes the valves and sends the gas to the flare.

## The attacks

| Attack | How it moves | How it ends with no defenses |
| --- | --- | --- |
| Remote access to liquefaction | A contractor's credentials, the enterprise network, an operator console, the cooling | The safety system stops the plant |
| Going for the safety system | An engineer's mail, the engineering workstation, the safety controller, the pressure | Gas is released |
| False readings in the control room | The historian, the values on the screen, the tank pressure | The safety system stops the plant |
| Ransomware at operations | A phishing message, the operations servers | The control room goes blind |

They have fifteen steps between them, each tied to its technique in MITRE ATT&CK for ICS. A release happens only in the second one, and any one of the five defenses on its path prevents it.

## The defenses

There are fifteen, from mail filtering to a physical key on the safety controller. Each has a cost, a level in the network and the IEC 62443 requirement it answers. The budget is 70 points and all of them together cost 133, so the choice is always about what to leave out.

## The response

Every attack has a playbook in seven phases, after the life cycle of NIST SP 800-61: prepare, detect and report, assess and triage, contain, eradicate, recover, and after the incident. A critical incident is reported to the National Cyber Security Agency within two hours, which is control IM 8 of Qatar's National Information Assurance Standard.

## The MCP server

A read-only server over stdio, with no dependencies. A client that supports MCP can read the plant, the defenses, the attacks and the playbooks, and try any set of defenses with the engine the site uses.

```json
{
  "mcpServers": {
    "mirqab": {
      "command": "npx",
      "args": ["-y", "github:SiteQ8/Mirqab"]
    }
  }
}
```

From a clone, run `node mcp/server.mjs`. To try it without a client, run `node mcp/server.mjs --selftest`.

| Tool | What it returns |
| --- | --- |
| `overview` | What the range is, its counts and the training notice |
| `list_units` | The six units, their readings with safe bands, and the safety system |
| `list_zones` | The levels of the network and the seven IEC 62443 foundational requirements |
| `list_controls` | The defenses with level, requirement, cost and what they block, detect or restore |
| `list_scenarios` | The attacks, with a short summary of each |
| `get_scenario` | One attack in full: every step, its ATT&CK technique, the lesson and the playbook |
| `plan_defense` | One attack against the defenses you pass, with the state of each step and the outcome |
| `assess_posture` | The budget spent, the coverage, and how many attacks a set of defenses stops |
| `glossary` | The glossary of 22 terms, with an optional search in Arabic or English |
| `sources` | The sources behind the range |

## Work on it

Node 18 or newer, and no packages to install.

```
git clone https://github.com/SiteQ8/Mirqab.git
cd Mirqab
npm run build       # data/src to docs/data/bundle.json, with cross-checks
npm test            # data, engine, wording, page and MCP tests
npm run preflight   # build check, tests and release checks in one go
python3 -m http.server 8000 --directory docs
```

The words and the numbers are in `data/src`, the engine that the site and the MCP server share is `docs/assets/core.js`, and `docs/assets/app.js` draws the page. The site is plain HTML, CSS and JavaScript with no framework, no tracking and no request to any other site.

## The name

A mirqab is the instrument a watchman looked through from the old forts of Qatar.

## Sources

- National Cyber Security Agency of Qatar: the National Information Assurance Standard v2.1, the National Incident Management Framework, the guidelines on ransomware and on distributed denial of service attacks, and the National Cyber Security Strategy 2024 to 2030
- NIST SP 800-82 Rev 3, Guide to Operational Technology Security
- NIST SP 800-61 Rev 3, Incident Response Recommendations and Considerations
- ISA/IEC 62443 series for industrial automation and control systems security
- MITRE ATT&CK for ICS

The links are in the About tab of the site and in `data/src/sources.json`.

## Limits

The plant is fictional and stands for no real facility. The attack paths carry no operational detail that could help an attacker. Mirqab is independent work for learning: it is not affiliated with or endorsed by the National Cyber Security Agency, and it does not replace its documents. See [NOTICE.md](NOTICE.md).

<!-- about -->
## In my textbook

<a href="https://cyberingulf.3li.info/"><img src="docs/about/books-en.webp" width="280" align="right" alt="The two books standing side by side, the English textbook in front and the Arabic reference behind it"></a>

Readers follow this same attack step by step in the chapter on operational technology of my textbook, [Cybersecurity in the Gulf](https://cyberingulf.3li.info/). When the details of an attack on an energy plant are published I replay its steps here first, and the chapter names the defenses that held.

Mirqab is the work of [Ali AlEnezi](https://3li.info), a senior security architect in Kuwait. [My other tools](https://github.3li.info/)

<br clear="both">

<div dir="rtl">

## بالعربية

<!-- film-ar -->
![عشر ثوان من مرقاب، هجوم على نظام السلامة يصل إلى الغاز، ثم يضاف دفاع واحد فيتوقف الهجوم نفسه](docs/about/flow.gif)

اختر دفاعات مصنع الغاز، وانظر هل يصل المهاجم.

**[افتحها](https://mirqab.3li.info/)** | [شرحها](https://mirqab.3li.info/about/)
<!-- /film-ar -->

<a href="https://gulfcyber.3li.info/"><img src="docs/about/books-ar.webp" width="280" align="left" alt="الكتابان واقفان جنبا إلى جنب، المرجع العربي في الأمام والكتاب الإنجليزي خلفه"></a>

هذا الهجوم نفسه يتتبعه القارئ خطوة خطوة في فصل الأنظمة الصناعية من كتابي [«المرجع الخليجي الشامل في الأمن السيبراني»](https://gulfcyber.3li.info/)، وإذا نشرت تفاصيل هجوم على منشأة طاقة جربت خطواته هنا أولا، ثم كتبت في الفصل ما صمد من الدفاعات.

مرقاب من عمل [علي العنزي](https://3li.info)، وهو مهندس وقيادي في أمن المعلومات في الكويت، و[هذه بقية أدواتي](https://github.3li.info/ar/).

<br clear="both">

</div>
<!-- /about -->

## License

MIT. See [LICENSE](LICENSE).
