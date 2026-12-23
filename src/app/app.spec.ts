import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render title', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Polling Station Management (Hardi)');
  });

  it('should filter electors by house number', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    const houseInput = compiled.querySelectorAll<HTMLInputElement>(
      '.filter-row input',
    )[1];
    houseInput.value = '53';
    houseInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const houseCells = Array.from(
      compiled.querySelectorAll<HTMLElement>(
        'tbody tr:not(:has(.empty-row)) td:nth-child(2)',
      ),
    );
    expect(houseCells.length).toBeGreaterThan(0);
    const houseNumbers = houseCells.map((cell) => cell.textContent?.trim() ?? '');
    const firstNonExactHouse = houseNumbers.findIndex((houseNo) => houseNo !== '53');
    expect(houseNumbers).toContain('53');
    expect(houseNumbers).toContain('153');
    expect(houseNumbers.slice(0, firstNonExactHouse)).toEqual(
      Array(firstNonExactHouse).fill('53'),
    );
    expect(houseNumbers.slice(firstNonExactHouse)).not.toContain('53');

    const ages = Array.from(
      compiled.querySelectorAll<HTMLElement>(
        'tbody tr:not(:has(.empty-row)) .age-text',
      ),
    ).map((element) => Number(element.textContent?.trim()));
    const exactHouseAges = ages.slice(0, firstNonExactHouse);
    expect(exactHouseAges).toEqual([...exactHouseAges].sort((a, b) => b - a));
  });
});
