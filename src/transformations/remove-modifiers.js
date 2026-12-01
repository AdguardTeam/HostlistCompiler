const _ = require('lodash');
const consola = require('consola');
const ruleUtils = require('../rule');

/**
 * The modifiers that make a rule apply to the whole document.
 *
 * `$frame` and `$subdocument` limit a rule to subdocument contexts. A DNS
 * list cannot express that limit, and removing the modifiers widens the rule
 * to the whole domain. Remove them only when the rule already applies to the
 * document because of one of these modifiers.
 */
const DOCUMENT_MODIFIERS = ['all', 'document', 'doc'];

/**
 * This transformation removes the following modifiers from the adblock-style rules:
 * $document, $doc, $all, $third-party, $3p, $popup, $network.
 *
 * It also removes $frame and $subdocument, but only from blocking rules that
 * have $document, $doc or $all. A rule keeps them when it is frame-only, when
 * it is an exception (`@@`) rule, or when a `$badfilter` rule cancels it: the
 * `$badfilter` rule and the rule it cancels must keep the same text.
 * `Validate`, when enabled, removes a rule that keeps them.
 *
 * @param {Array<string>} rules - rules to transform
 * @param {Object} [context] - shared transformation context
 * @param {Set<string>} [context.badfilterTargets] - texts of the rules that
 *     `$badfilter` rules cancel in all sources
 * @returns {Array<string>} filtered rules
 */
function removeModifiers(rules, context = {}) {
    const filtered = [];
    const badfilterTargets = ruleUtils.collectBadfilterTargets(rules);
    if (context.badfilterTargets) {
        context.badfilterTargets.forEach((target) => {
            badfilterTargets.add(ruleUtils.convertNonAsciiToPunycode(target));
        });
    }

    let modifiedCount = 0;
    rules.forEach((rawRuleText) => {
        const ruleText = rawRuleText.trim();
        if (_.isEmpty(ruleText) || ruleUtils.isComment(ruleText)) {
            filtered.push(ruleText);
            return;
        }

        let props;
        try {
            props = ruleUtils.loadAdblockRuleProperties(ruleText);
        } catch {
            consola.debug(`Not an adblock rule, ignoring it: ${ruleText}`);
            filtered.push(ruleText);
        }

        // `frame` and `subdocument` limit a rule to subdocument contexts.
        // Removing them widens the rule to the whole domain, so remove them
        // only from a blocking rule that already applies to the document.
        // An exception rule would become a whole-domain allow, and a
        // `$badfilter` rule would cancel a wider rule. The rule that a
        // `$badfilter` rule cancels keeps them too, so the pair keeps
        // matching. `Validate` removes the rule when `frame` or `subdocument`
        // stays in it.
        const hasDocumentModifier = DOCUMENT_MODIFIERS.some(
            (name) => ruleUtils.findModifier(props, name),
        );
        const hasBadfilterModifier = Boolean(ruleUtils.findModifier(props, 'badfilter'));
        const isBadfilterTarget = hasDocumentModifier
            && badfilterTargets.has(
                ruleUtils.convertNonAsciiToPunycode(ruleUtils.adblockRuleToString(props)),
            );
        const canDropSubdocumentModifiers = hasDocumentModifier
            && !props.whitelist
            && !hasBadfilterModifier
            && !isBadfilterTarget;

        let modified = false;
        modified = ruleUtils.removeModifier(props, 'third-party') || modified;
        modified = ruleUtils.removeModifier(props, '3p') || modified;

        // eslint-disable-next-line no-restricted-syntax
        for (const name of DOCUMENT_MODIFIERS) {
            modified = ruleUtils.removeModifier(props, name) || modified;
        }

        if (canDropSubdocumentModifiers) {
            modified = ruleUtils.removeModifier(props, 'frame') || modified;
            modified = ruleUtils.removeModifier(props, 'subdocument') || modified;
        }

        modified = ruleUtils.removeModifier(props, 'popup') || modified;
        modified = ruleUtils.removeModifier(props, 'network') || modified;
        filtered.push(ruleUtils.adblockRuleToString(props));

        if (modified) {
            modifiedCount += 1;
        }
    });

    consola.info(`Removed modifiers from ${modifiedCount} rules`);
    return filtered;
}

module.exports = removeModifiers;
