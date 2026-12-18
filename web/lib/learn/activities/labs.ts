import type { Activity } from './engine.ts';

export const labPractice: Activity[] = [
    {
        id: 'functions-resume', version: 1, concept: 'functions', kind: 'predict', difficulty: 'intro',
        objective: 'Locate the next assignment after a nested call returns.',
        prompt: 'Pause just as trim returns 6. Which assignment finishes next?',
        code: [
            'def trim(size):',
            '    return size - 2',
            'def frame(size):',
            '    width = trim(size)',
            '    return width * 3',
            'area = frame(8)',
        ],
        choices: [
            {
                text: 'area gets 6', misconception: 'return-skips-caller',
                feedback: 'The script is waiting for frame. Find the line that actually called trim and place 6 there.',
            },
            {
                text: 'width gets 6',
                feedback: 'The waiting call to trim is on the right side of the width assignment.',
            },
            {
                text: 'size in frame gets 6', misconception: 'argument-receives-return',
                feedback: 'size supplied the argument. Look to the left of the equals sign for the destination.',
            },
        ],
        answer: 1,
        hints: [
            'Which function is directly below trim on the stack?',
            'Replace the call to trim with its result, leaving the rest of that line alone.',
            'Inside frame the waiting line becomes width = 6. The multiplication still has to run.',
        ],
        explanation: 'frame picks up at width = 6 with its own size still 8. It returns 6 × 3, so area eventually gets 18.',
        transfer: 'When a helper returns the right number but the report shows a wrong total, inspect how its caller uses that number.',
    },
    {
        id: 'recursion-pairs', version: 1, concept: 'recursion', kind: 'debug', difficulty: 'core',
        objective: 'Cover every stopping point when recursion advances by two.',
        prompt: 'The input is 0 to 20 matching socks. Count complete pairs. Four socks work, but five lead to a call with n = −1. Which line and replacement fix every input in range?',
        code: [
            'def pairs(n):',
            '    if n == 0:',
            '        return 0',
            '    return 1 + pairs(n - 2)',
        ],
        line: 1,
        choices: [
            {
                text: 'if n == 1:', misconception: 'base-skips-zero',
                feedback: 'This catches odd starts. Trace 4, 2, 0 and check where an even start would stop.',
            },
            {
                text: 'if n <= 2:', misconception: 'premature-base',
                feedback: 'At 2 this returns zero, losing a complete pair. Test the smallest input that should count one pair.',
            },
            {
                text: 'if n < 2:',
                feedback: 'With zero or one sock left, no more pairs can be made.',
            },
        ],
        answer: 2,
        hints: [
            'Look at the rule for stopping before another call.',
            'Write the remaining sock counts for both 4 and 5. Which small counts can appear?',
            'The paths reach 2 then 0, or 3 then 1. Return zero at both 0 and 1 while still counting a pair at 2.',
        ],
        explanation: 'Subtracting two preserves parity. The test n < 2 catches both possible remainders. For 5, the call at 1 returns 0, the call at 3 returns 1 and the call at 5 returns 2.',
        transfer: 'For batches of three, test all three possible leftovers before trusting the stopping rule.',
    },
    {
        id: 'references-snapshots', version: 1, concept: 'references', kind: 'classify', difficulty: 'core',
        objective: 'Distinguish aliases from independent lists with matching values.',
        prompt: 'After the final append, classify each pair of Python names.',
        code: ['a = [6]', 'b = a', 'c = a.copy()', 'd = [6, 2]', 'b.append(2)'],
        labels: ['Same list', 'Separate lists, equal contents', 'Different contents'],
        items: [
            {
                text: 'a and b', answer: 0,
                feedback: 'b = a gives both names the same destination. Follow the append to that one list.',
            },
            {
                text: 'a and c', answer: 2,
                feedback: 'The copy happens before the append. Compare the length of c with the new length of a.',
            },
            {
                text: 'b and d', answer: 1,
                feedback: 'The literal for d creates another list. Check its two values against the updated b.',
            },
        ],
        hints: [
            'Count the lists created by literals and copies.',
            'Give each list a letter. Draw an arrow from each name before following the append.',
            'a and b both reach the changed list [6, 2]. c still has [6]. The literal for d already held [6, 2].',
        ],
        explanation: 'a and b are aliases. c is an earlier copy with one element. b == d is true because the values match, while b is d is false because the lists were created separately.',
        transfer: 'To predict which view will change after a second append, check which views share the same list.',
    },
    {
        id: 'dynamic-arrays-reserve', version: 1, concept: 'dynamic-arrays', kind: 'transfer', difficulty: 'core',
        objective: 'Plan capacity for a bounded burst of appends.',
        prompt: 'A sensor buffer already stores 3 readings. Before a flight you can choose its total capacity. Up to 4 more readings will arrive, with no deletions. What is the smallest capacity that avoids growth during the flight?',
        choices: [
            {
                text: '4 slots', misconception: 'capacity-as-spare-slots',
                feedback: 'Four slots include the three occupied ones. Count how many appends fit before all four are full.',
            },
            {
                text: '8 slots',
                feedback: 'Eight works but leaves a slot unused even after the largest burst. Try reducing capacity by one.',
            },
            {
                text: '7 slots',
                feedback: 'Three occupied slots plus four spare slots cover the largest burst exactly.',
            },
        ],
        answer: 2,
        hints: [
            'Capacity includes every occupied slot.',
            'Draw three filled boxes. Give each possible arrival one empty box.',
            'At peak load the last reading lands at index 6, so slots 0 through 6 must exist.',
        ],
        explanation: 'With capacity 7, length can grow from 3 to 7 without copying into larger storage. The final append fills the last slot. Growth would be needed for the next one.',
        transfer: 'If readings can exceed the forecast, weigh the memory cost of spare slots against the delay of copying during flight.',
    },
    {
        id: 'linked-lists-promote', version: 1, concept: 'linked-lists', kind: 'order', difficulty: 'stretch',
        objective: 'Move a node while preserving a path to the rest of the list.',
        prompt: 'Move B to the front of A → B → C. Initially head points to A, tail points to C and moving is unset. Arrange the writes to leave B → A → C.',
        steps: ['moving.next = head', 'head = moving', 'moving = head.next', 'head.next = moving.next'],
        before: [[2, 3], [3, 0], [0, 1]],
        feedback: 'Check which node each name reaches at every write. Save B first and use its link to C before replacing that link.',
        hints: [
            'The only way to name B initially is through A.',
            'Save B in moving. Make A skip B while B still points to C.',
            'After linking A to C, point B back to A. Only then can head leave A and move to B.',
        ],
        explanation: 'Saving B lets you bypass it without losing it. A takes the old link to C, then B takes the old head as its successor. Changing head last leaves C as the tail.',
        transfer: 'A list of recently opened files can move one entry to the front without copying its contents.',
    },
    {
        id: 'stacks-queues-dispatch', version: 1, concept: 'stacks-queues', kind: 'build', difficulty: 'intro',
        objective: 'Construct a queue by coordinating arrivals and a dispatch.',
        prompt: 'A printer takes the front job and adds new jobs at the back. Reach the target in at most three operations. Read the front on the left.',
        initial: [2, 5], target: [5, 8, 3], limit: 3,
        operations: [
            { action: 'take', end: 'front' },
            { action: 'add', end: 'back', value: 8 },
            { action: 'add', end: 'back', value: 3 },
        ],
        feedback: 'Check both ends. Only job 2 should leave, and new jobs keep their arrival order behind 5.',
        hints: [
            'Compare the first waiting job with the first job in the target.',
            'Dispatch once. The remaining two moves must add the missing jobs in order.',
            'Dispatch 2, then enqueue 8 and 3. You can also move the dispatch between the two arrivals.',
        ],
        explanation: 'The first removal always takes 2. Job 5 stays ahead of the new arrivals, so adding 8 before 3 works whether the dispatch comes first, between arrivals or last.',
        transfer: 'A print log can show several possible event orders for the same final queue. Record dispatch times if the exact history matters.',
    },
    {
        id: 'sorting-cost', version: 1, concept: 'sorting', kind: 'compare', difficulty: 'stretch',
        objective: 'Use comparison and swap counts to evaluate a cost model.',
        prompt: 'On [4, 2, 3, 1, 5], each value comparison costs 1 unit and each swap costs 2. Ignore other work. Which lab sort has the lowest total cost?',
        code: [
            'Sort       Comparisons  Swaps',
            'Bubble          10        5',
            'Selection       10        1',
            'Insertion        7        5',
        ],
        choices: [
            {
                text: 'Bubble sort',
                feedback: 'Bubble ties selection on comparisons but uses four extra swaps. Price those extra exchanges at two units each.',
            },
            {
                text: 'Selection sort',
                feedback: 'One swap places 1 at the front and 4 in its final slot.',
            },
            {
                text: 'Insertion sort', misconception: 'comparisons-only',
                feedback: 'Insertion saves three comparisons over selection. Check whether that covers the cost of four additional swaps.',
            },
        ],
        answer: 1,
        hints: [
            'The smallest comparison count is only one part of the cost.',
            'For each row, double the swaps and add the comparisons.',
            'Bubble costs 10 + 10 = 20. Insertion costs 7 + 10 = 17. Selection adds just 2 to its 10 comparisons.',
        ],
        explanation: 'Selection costs 12 units, insertion 17 and bubble 20. On this input one long exchange saves enough swaps to offset the extra comparisons.',
        transfer: 'If swaps were free, insertion would win on these numbers. A different input can also change the counts.',
    },
];

export const labAssessment: Activity[] = [
    {
        id: 'l-invoice', version: 1, concept: 'functions', kind: 'order', difficulty: 'intro',
        objective: 'Reconstruct nested calls and returns in a billing calculation.',
        prompt: 'The script calls invoice for an order of 20. Put the four events in execution order.',
        code: [
            'def fee(amount):',
            '    return amount // 10',
            'def invoice(amount):',
            '    extra = fee(amount)',
            '    return amount + extra',
            'due = invoice(20)',
        ],
        steps: [
            'invoice binds extra to 2',
            'invoice calls fee with 20',
            'invoice returns 22 to the script',
            'fee returns 2 to invoice',
        ],
        before: [[1, 3], [3, 0], [0, 2]],
        feedback: 'Follow the assignment to extra. It waits for fee to return, and invoice needs extra before it can return the sum.',
        hints: [
            'A caller pauses while its helper runs.',
            'Pair the call to fee with the result it sends back. Which assignment needs that result?',
            'fee receives 20 and returns 2. Only then can invoice store 2 in extra and add it to 20.',
        ],
        explanation: 'The inner call ends first. Its result supplies extra in the waiting invoice frame. The outer return sends 22 to the script, where due receives it.',
        transfer: 'If the wrong amount appears on a receipt, check the fee result separately from the sum that uses it.',
    },
    {
        id: 'l-digits', version: 1, concept: 'recursion', kind: 'predict', difficulty: 'core',
        objective: 'Trace local values as recursive calls return.',
        prompt: 'What number reaches label after all calls finish?',
        code: [
            'def digits(n):',
            '    if n == 0:',
            '        return 0',
            '    prior = digits(n - 1)',
            '    return 10 * prior + n',
            'label = digits(3)',
        ],
        choices: [
            {
                text: '0', misconception: 'shared-frames',
                feedback: 'The base call has n = 0, but waiting frames keep their own n. Write n beside each unfinished return.',
            },
            {
                text: '321', misconception: 'call-order-as-return-order',
                feedback: 'The calls start at 3 and descend. Read the waiting frames in reverse order to see which digit is added first.',
            },
            {
                text: '123',
                feedback: 'The call at 1 appends its digit first, then the calls at 2 and 3 append theirs.',
            },
        ],
        answer: 2,
        hints: [
            'The multiplication happens after the smaller call returns.',
            'Start with the return at zero. Use each answer as prior in the next waiting frame.',
            'The call at 1 returns 10 × 0 + 1. The call at 2 returns 10 × 1 + 2. Use 12 as prior in the last return.',
        ],
        explanation: 'The frames open at 3, 2, 1 and 0. They return 0, 1, 12 and finally 123. Each multiply by ten frees the units place for that frame’s digit.',
        transfer: 'To print a file path from root to leaf, follow parent links first. Add each folder name after the parent call returns.',
    },
    {
        id: 'l-cart', version: 1, concept: 'references', kind: 'transfer', difficulty: 'stretch',
        objective: 'Isolate an edit inside a nested collection.',
        prompt: 'A cart holds one list of integer item IDs per shop. For a trial order, append 7 to the first shop in draft without changing cart. Which setup works for the fixed final line?',
        code: ['cart = [[4], [8]]', '___', 'draft[0].append(7)'],
        choices: [
            {
                text: 'draft = cart.copy()', misconception: 'shallow-copy-is-deep',
                feedback: 'Only the outer list is new. Trace draft[0] and cart[0] to the shared list that receives the append.',
            },
            {
                text: 'draft = [cart[0].copy(), cart[1]]',
                feedback: 'The first shop has its own list in draft, and the second shop stays untouched.',
            },
            {
                text: 'draft = [cart[0], cart[1].copy()]',
                feedback: 'This isolates the second shop. Check the index on the append and copy the shop it actually edits.',
            },
        ],
        answer: 1,
        hints: [
            'Find the exact object that receives append.',
            'Sketch the outer list and the two shop lists separately. Which inner arrow must change?',
            'The new first shop must start with [4] in its own list. The second shop can be shared because the only edit targets index 0.',
        ],
        explanation: 'Copying the first shop gives draft its own destination for the append. The draft becomes [[4, 7], [8]] while the cart remains [[4], [8]]. The second shop is still shared.',
        transfer: 'If both shops can change, copy both shop lists. If IDs become mutable records, check whether edits also reach inside each record.',
    },
    {
        id: 'l-buffer', version: 1, concept: 'dynamic-arrays', kind: 'classify', difficulty: 'core',
        objective: 'Separate occupied indices from spare and unallocated slots after a deletion.',
        prompt: 'A buffer of capacity 5 holds [6, 2, 8, 4]. Delete the element at index 1 and shift the rest left. Capacity stays fixed. Classify each zero-based index after the deletion.',
        labels: ['Stored element', 'Spare slot', 'Outside storage'],
        items: [
            {
                text: 'Index 2', answer: 0,
                feedback: 'The original last element shifts left from index 3. Find its new position.',
            },
            {
                text: 'Index 3', answer: 1,
                feedback: 'The deletion shortens the list by one. Check where the new last element sits and which slot it leaves free.',
            },
            {
                text: 'Index 5', answer: 2,
                feedback: 'Five allocated slots begin at zero. Count out the five indices before placing this one.',
            },
            {
                text: 'Index 4', answer: 1,
                feedback: 'Index 4 was already free. Check whether this deletion releases any allocated storage.',
            },
        ],
        hints: [
            'Length and capacity describe two different boundaries.',
            'Cross out 2, close the gap and draw the five slots again.',
            'The buffer now holds 6, 8 and 4 at indices 0 through 2. The two remaining slots are allocated and empty.',
        ],
        explanation: 'Index 2 holds 4. Indices 3 and 4 are spare slots within capacity. Index 5 would need a sixth slot. Only indices below the new length of 3 contain elements.',
        transfer: 'A reader that loops to capacity can process empty slots as data. Use the logical length when exporting records.',
    },
    {
        id: 'l-detach', version: 1, concept: 'linked-lists', kind: 'debug', difficulty: 'core',
        objective: 'Repair both endpoints when removing the first node.',
        prompt: 'This pseudocode removes the first node from a nonempty list. A one-node list keeps a stale tail and a longer list loses its tail. Which line and replacement fix both cases?',
        code: ['removed = head', 'head = removed.next', 'if head != null:', '    tail = null', 'return removed.value'],
        line: 2,
        choices: [
            {
                text: 'if head == null:',
                feedback: 'Only an empty result needs the tail cleared.',
            },
            {
                text: 'if removed == null:',
                feedback: 'removed points to the original first node in both cases. Test the new beginning of the list instead.',
            },
            {
                text: 'if head == tail:',
                feedback: 'After removing A from A → B, head and tail both point to B. Clearing tail then loses the last node reference. Test for an empty result.',
            },
        ],
        answer: 0,
        hints: [
            'The tail should survive whenever at least one node remains.',
            'Trace a single A, then A → B. Compare the new head in each case.',
            'For A alone the new head is null, so clear tail. For A → B the new head is B, so keep tail at B.',
        ],
        explanation: 'Advancing head removes the first node from the reachable chain. If head is now null, the old tail was also the removed node. Otherwise the last node is unchanged.',
        transfer: 'When draining a linked queue, check both endpoints before accepting a new first arrival.',
    },
    {
        id: 'l-undo', version: 1, concept: 'stacks-queues', kind: 'build', difficulty: 'core',
        objective: 'Replace recent edits while preserving an older undo entry.',
        prompt: 'An editor stores edit IDs in a stack with the top on the right. Undo removes the top and each new edit goes on top. Reach the target in at most four moves.',
        initial: [2, 7, 5], target: [2, 9, 4], limit: 4,
        operations: [
            { action: 'take', end: 'back' },
            { action: 'add', end: 'back', value: 4 },
            { action: 'add', end: 'back', value: 9 },
        ],
        feedback: 'Compare the stacks from the bottom. Keep 2, uncover it by undoing newer edits, then add the target edits from bottom to top.',
        hints: [
            'Undo always removes the most recent remaining edit.',
            'Find the longest starting sequence shared by both stacks. Remove everything above it.',
            'Undo 5, then 7. With only 2 left, put 9 above it before adding the new top edit 4.',
        ],
        explanation: 'Two pops expose 2. Pushing 9 then 4 makes 4 the next edit to undo. Pushing before the second pop would cover the old edit 7.',
        transfer: 'If the editor must also support Redo, save popped edits separately so the most recently undone edit can be restored first.',
    },
    {
        id: 'l-arrivals', version: 1, concept: 'sorting', kind: 'transfer', difficulty: 'stretch',
        objective: 'Choose a sort that preserves arrival order on ties.',
        prompt: 'A race lists finishers A, B, C, D in registration order. Their times are [2, 4, 4, 1]. Sort by time alone, fastest first. Which lab algorithms guarantee registration order for tied times on every input?',
        choices: [
            {
                text: 'Only insertion sort',
                feedback: 'Insertion moves an item past strictly larger neighbors. Check whether bubble ever swaps equal neighbors either.',
            },
            {
                text: 'All three sorts', misconception: 'sorted-implies-stable',
                feedback: 'Selection can put the right times in order while moving a runner past a tie. Trace the swaps of A with D, then B with A.',
            },
            {
                text: 'Bubble and insertion sort',
                feedback: 'Their adjacent swaps require a strict difference, so tied runners cannot cross.',
            },
        ],
        answer: 2,
        hints: [
            'Watch runner identities as well as times.',
            'To reverse B and C using only neighbor swaps, those two would have to swap with each other.',
            'Selection first puts D at the front, leaving D, B, C, A. Moving A into second place then sends B behind C.',
        ],
        explanation: 'Bubble and insertion return D, A, B, C. Their strict neighbor comparisons keep ties in order on every input. Selection returns D, A, C, B here because it can exchange distant entries.',
        transfer: 'If the rules allow a second key, sorting by time and then a unique registration number also specifies the tie order.',
    },
    {
        id: 'l-chain', version: 1, concept: 'recursion', kind: 'complete', difficulty: 'stretch',
        objective: 'Combine a base case with progress along a linked list.',
        prompt: 'Count nodes in a chain of up to six nodes ending at null, including repeated values. Which expression fills the return in this pseudocode?',
        code: ['count(node):', '    if node == null:', '        return 0', '    return ___'],
        choices: [
            {
                text: '1 + count(node.next)',
                feedback: 'Count the current node once, then count the shorter chain.',
            },
            {
                text: 'node.value + count(node.next)',
                feedback: 'That sums stored values. Try a single node holding 8 and compare its value with the number of nodes.',
            },
            {
                text: '1 + count(node)', misconception: 'no-recursive-progress',
                feedback: 'The next call receives the same node, so it cannot reach null from a nonempty chain. Follow a link before calling again.',
            },
        ],
        answer: 0,
        hints: [
            'A nonempty chain consists of one node and its remaining chain.',
            'Check two things. Each call must get closer to null, and each real node must contribute exactly one.',
            'For A → B → null the empty suffix returns 0. B adds 1 to that answer and A adds 1 again, even if their values match.',
        ],
        explanation: 'Following next reduces the number of nodes left by one. The null call returns 0, then every waiting frame adds 1 for its own node. The values never affect the count.',
        transfer: 'A cycle breaks the assumption that next eventually reaches null. Check for repeated node identities if cycles are possible.',
    },
];
