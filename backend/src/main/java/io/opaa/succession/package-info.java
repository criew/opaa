/**
 * The lifecycle of ownership and responsibility (ADR-0036 Entscheidung 6): the derived state
 * "Nachfolge offen", the detection run and the operational list. Sits above {@code io.opaa.asset},
 * {@code io.opaa.space} and {@code io.opaa.group}, which each contribute a {@link
 * io.opaa.permission.SuccessionFindingSource}. {@code succession_cases} stores only what cannot be
 * derived: when a state was first seen and when it ended.
 */
package io.opaa.succession;
