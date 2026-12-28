# DevGuard Pro
A Blood testing toolkit for small pricing and rewards functions.

## Phone demo
Download DevGuardPro.html and open it in a browser with JavaScript enabled. If a file preview shows only text, choose Open with a browser or serve the folder from a development workspace. No server or account is required for the offline dashboard. It displays recorded runs. Running new checks requires a terminal with Blood and Python.

1. Choose Demo in Test History. Filter to Failed. At ₹500 the faulty checkout charges ₹40 when delivery should be free.
2. Show the comparison in the saved Demo source under runs. The strict greater-than operator excludes the exact threshold.
3. Select Full suite. All 21 checks now pass. Export JSON to show the individual results.
4. Explain that a passing suite only covers tested cases. An incorrect requirement could still make a test misleading.

## Run in a Linux terminal
Use a Linux x86-64 development workspace with Python 3.10+, curl and Blood 0.0.25. From Android, a remote Linux terminal can run these commands. The phone itself was not tested. Extract the archive and open the DevGuardPro directory first.

    curl -fsSL https://blood-lang.org/install.sh -o /tmp/install-blood.sh
    sh /tmp/install-blood.sh --version 0.0.25
    export PATH="$HOME/.blood/bin:$PATH"
    python3 guard.py test

Review the official installer before running it. No pip packages required. The VM avoids the native Clang dependency for these tests.

| Command after python3 guard.py | Purpose |
|---|---|
| demo | Introduce a strict comparison in a temporary copy. Expect exit 1. |
| replay shipping_500 | Reproduce the latest saved failure for that check. Expect exit 1. |
| test | Run the current code, including saved regressions. Expect exit 0 for the supplied source. |
| verify | Run only the Blood tests in main.blood, initially three properties. |
| report | Rebuild the offline page from saved JSON files. |

Replay without a name selects the latest failure. Replay does not append history. A nonzero exit can also indicate setup errors, so read the output. Use blood test --engine vm for the three properties directly.

## How it works
- main.blood implements delivery fees, discounts and points. Blood generates property inputs and evaluates every assertion. The properties check free shipping from ₹500, a 10% discount ceiling and one extra point per ₹100.
- guard.py generates 18 deterministic checks from independent expected-value rules. Each function is tested at 0, 1, just below, at and just above its threshold, and 5000. A temporary Blood package combines these assertions with the source.
- Each failed boundary assertion is saved in regressions.json and merged by name into future full runs. This preserves the old expected value even when the generator changes. Review saved expectations when business rules change. Property failures use replay information instead.
- runs pairs each result with its exact Blood source in a text file. Only replay trusted snapshots. Review history before sharing because it contains source code.
- template.html renders local history with rule-based hints. The comparison uses the previous run with the same check names. A property counts once even if it exercises many inputs.

## Extend the toolkit
Add a single-argument u64 function in main.blood and a matching entry in the Python rules dictionary with an integer boundary greater than one and an independent expected-value function. Add a Blood property for a rule that should always hold. Run test, deliberately change an operator and repeat. Restore the operator and verify the regression. This prototype does not parse arbitrary languages or prove correctness for all possible inputs.

## Viva
**Why test adjacent values?** The difference between > and >= is visible only at equality.
**What is a property?** A condition checked over generated inputs, such as the discount never exceeding a tenth of the total.
**Why preserve failures?** A snapshot reproduces the old defect. A regression assertion checks whether it returns in newer code.
**What is original here?** DevGuard connects Blood's test runner to domain-specific boundary generation, saved assertions, diagnostic hints and offline comparison.

Blood project and installation reference: https://github.com/anomalyco/blood
