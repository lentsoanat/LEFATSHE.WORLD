import test from 'node:test';
import assert from 'node:assert/strict';
import { selectPreferredFemaleVoice, type SpeechVoiceLike } from './speechVoice';

test('selectPreferredFemaleVoice prefers female English voices over male default voices', () => {
  const voices: SpeechVoiceLike[] = [
    { name: 'Daniel', lang: 'en-GB', localService: true, default: true },
    { name: 'Microsoft David Desktop', lang: 'en-US', localService: true },
    { name: 'Samantha', lang: 'en-US', localService: true },
    { name: 'Alex', lang: 'en-US', localService: true },
  ];

  const picked = selectPreferredFemaleVoice(voices, 'en');
  assert.equal(picked?.name, 'Samantha');
});

test('selectPreferredFemaleVoice prefers Google UK English Female over Google UK English Male', () => {
  const voices: SpeechVoiceLike[] = [
    { name: 'Google UK English Male', lang: 'en-GB' },
    { name: 'Google UK English Female', lang: 'en-GB' },
  ];

  const picked = selectPreferredFemaleVoice(voices, 'en');
  assert.equal(picked?.name, 'Google UK English Female');
});

test('selectPreferredFemaleVoice prefers Microsoft Aria/Jenny/Zira over Mark/Guy', () => {
  const voices: SpeechVoiceLike[] = [
    { name: 'Microsoft Mark - English (United States)', lang: 'en-US' },
    { name: 'Microsoft Guy Online (Natural) - English (United States)', lang: 'en-US' },
    { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US' },
  ];

  const picked = selectPreferredFemaleVoice(voices, 'en');
  assert.equal(picked?.name, 'Microsoft Aria Online (Natural) - English (United States)');
});

test('selectPreferredFemaleVoice avoids novelty voices and handles empty lists', () => {
  assert.equal(selectPreferredFemaleVoice([]), null);

  const voices: SpeechVoiceLike[] = [
    { name: 'Zarvox', lang: 'en-US', localService: true },
    { name: 'Karen', lang: 'en-AU', localService: true },
  ];
  assert.equal(selectPreferredFemaleVoice(voices)?.name, 'Karen');
});
