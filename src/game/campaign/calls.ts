import type { Line } from './script.ts';
export const battleLines: Record<number, Line[]> = {
  '2': [
    ['Brannoc', 'Eyes on the trees.'],
    ['Teodor', 'Keep the torches lit!'],
    ['Hedda', 'Wolves! Children in the carts!'],
    ['Brannoc', 'Troll! Bring it down at the knees!'],
    ['Teodor', 'They are at the bell!'],
    ['Brannoc', 'Breach! Fill it!'],
    ['Brannoc', "It's going under! Build it again!"],
    ['Brannoc', 'That is one.'],
    ['Teodor', 'Move the carts. We go on.'],
    ['Brannoc', 'The bell is taken. Back to the last camp.'],
  ],
  '3': [
    ['Brannoc', 'Here they come. The quiet ones.'],
    ['Hedda', "Don't listen to it! Keep working!"],
    ['Teodor', 'Got them. Next house!'],
    ['Teodor', 'No... Keep moving.'],
    ['Brannoc', "His wall's going! Help them!"],
    ['Hedda', 'Wolves! On our side, this time!'],
    ['Varen', 'Behind you, brother.'],
    ['Teodor', 'They are at the bell!'],
    ['Brannoc', 'Breach! Fill it!'],
    ['Brannoc', 'That is one.'],
    ['Teodor', 'Light the fires. We go on.'],
    ['Brannoc', 'The bell is taken. Back to the last camp.'],
  ],
};
export const turningPoints: Record<number, Line[]> = {
  '7': [['Wenna', 'Lower the stairs! Let them up!']],
  '11': [['Brannoc', "Mardek's left his wall! They're coming through!"]],
  '12': [
    ['Hedda', 'Wargs! ... Wait. Why would they be here in Kingsbell?'],
    ['Kael', 'My father says your dead will not stop at rivers. For today we fight together.'],
    ['Brannoc', "Well. Now I've seen everything."],
  ],
};
