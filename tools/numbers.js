/* What learners choose from when they hear a price, a time or a number. The API works it out too (Number.cs), and also
   checks what is written. Both have to pass test/number-cases.json. */
const HOURS = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' ');

function amountsLike(amount) {
  const [tens, ones] = [Math.floor(amount / 10), amount % 10];
  if (amount === 1) return [10, 11, 21];
  if (amount === 11) return [1, 10, 12];
  if (amount === 10) return [1, 11, 20];
  if (amount === 100) return [1, 10, 60];
  if (amount < 10) return [10 + ones, 10 * ones, 11 * ones];
  if (amount < 20) return [ones, 10 * ones, 11 * ones];
  if (ones === 0) return [tens, 10 + tens, 11 * tens];
  if (ones === tens) return [ones, 10 + ones, 10 * ones];
  return [10 * ones + tens, 10 + ones, 10 * tens];
}

function timesLike(hour, minutes) {
  const before = hour === 1 ? 12 : hour - 1;
  const after = (hour % 12) + 1;
  if (minutes === 0) return [`${hour}:30`, `${before}:30`, `${after}:00`];
  if (minutes === 30) return [`${after}:30`, `${after}:00`, `${hour}:00`];
  return [`${hour}:${60 - minutes}`, `${after}:${minutes}`, `${after}:${60 - minutes}`];
}

function tipFor(amount) {
  if (amount > 10 && amount < 20) return 'Numbers from 11 to 19 end in -lika.';
  if (amount < 20 || amount === 100) return null;
  return amount % 10 ? 'The tens come first, and then the rest.' : 'Twenty, thirty and so on end in -dešimt.';
}

module.exports = (text, shows) => {
  const time = /^(1[0-2]|[1-9]):(00|15|30|45)$/.exec(shows);
  if (time) {
    const [hour, minutes] = [Number(time[1]), Number(time[2])];
    return {
      question: 'What time is it?',
      decoys: timesLike(hour, minutes),
      tip: /pusė/i.test(text) ? `It says that half of the ${HOURS[hour % 12]} hour has gone.` : null,
    };
  }
  const amount = /^([1-9]\d?|100)( €)?$/.exec(shows);
  if (!amount) throw Error(`shows "${shows}", which isn't a price, a time or a number up to 100`);
  const unit = amount[2] ?? '';
  return {
    question: unit ? 'How much is it?' : 'Which number is it?',
    decoys: amountsLike(Number(amount[1])).map((other) => `${other}${unit}`),
    tip: tipFor(Number(amount[1])),
  };
};
